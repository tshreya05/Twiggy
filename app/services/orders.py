"""Preview, the confirmation gate, placing, tracking and cancelling orders.

The gate (all enforced here, on the server; the model cannot skip it):
- preview_order validates the cart and issues a random confirmation_id bound to the user, a SHA-256
  of the exact cart (restaurant, dish ids, quantities, prices) and a 5-minute expiry;
- place_order accepts it once: unknown / other user's / expired / used / cart changed are refused;
- one cart makes one order: placing locks the cart first, so several confirmations for the same cart,
  used at the same moment, can't each place it;
- a total above ₹2,000, or above the user's profile budget, also needs amount_confirmed=true;
- a confirmation also covers who the order is for and the address, so changing either needs a new preview;
- the delivery address always comes from the user's profile, never from a tool argument.

Order progress is simulated from the time since placing (see advance()).
"""

import hashlib
import json
import math
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import Cart, Confirmation, Order, OrderEvent, Restaurant, User, utcnow
from app.schemas.tools import (
    CancelOrderOutput,
    CartLine,
    CartView,
    OrderEventOut,
    OrderView,
    PlaceOrderOutput,
    PreviewOrderOutput,
    TrackOrderOutput,
)
from app.services import people
from app.services.allergens import unchecked_warning
from app.services.cart import cart_eta, cart_view, get_cart, lock_cart
from app.services.errors import NotFound, TwiggyError

FLOW = ("PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED")
CANCELLABLE = ("PLACED", "ACCEPTED")
BLOCKING = ("allergen", "diet", "closed_restaurant")  # never orderable, whatever the user confirms


def _aware(dt: datetime) -> datetime:
    """SQLite returns naive datetimes; everything here is UTC."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def cart_hash(db: Session, user: User, cart: Cart) -> str:
    """What a confirmation covers: these dishes at these prices, for this person, to this address."""
    items = sorted((i.dish_id, i.quantity, i.dish.price_inr) for i in cart.items)
    payload = json.dumps({"user": user.id, "person": people.active_id(db, user), "address": user.address,
                          "restaurant": cart.restaurant_id, "items": items}, separators=(",", ":"))
    return hashlib.sha256(payload.encode()).hexdigest()


def _rupees(n: int) -> str:
    return f"₹{n:,}"


def _refuse_blocking(view: CartView) -> None:
    blocking = [v for v in view.violations if v.kind in BLOCKING]
    if blocking:
        raise TwiggyError("CART_INVALID", "This cart can't be ordered: " + "; ".join(v.message for v in blocking),
                          status=422)


# ---------------------------------------------------------------- preview

def preview_order(db: Session, user: User, max_total_inr: int | None = None) -> PreviewOrderOutput:
    s = get_settings()
    cart = get_cart(db, user)
    if not cart.items:
        raise TwiggyError("EMPTY_CART", "The cart is empty. Add a dish first.", status=422)
    view = cart_view(db, user, cart)
    _refuse_blocking(view)
    total = view.total_inr
    if max_total_inr is not None and total > max_total_inr:
        raise TwiggyError("OVER_BUDGET", f"The cart total {_rupees(total)} is over the {_rupees(max_total_inr)} "
                                         f"asked for. Remove or swap a dish first.", status=422)

    high_value = total > s.high_value_threshold_inr
    over_budget = total > user.default_budget_inr
    conf = Confirmation(id="cnf_" + secrets.token_urlsafe(18), user_id=user.id, cart_hash=cart_hash(db, user, cart),
                        total_inr=total, high_value=high_value or over_budget,
                        expires_at=utcnow() + timedelta(seconds=s.confirmation_ttl_seconds))
    db.add(conf)
    db.flush()

    reasons = []
    if high_value:
        reasons.append(f"it is above {_rupees(s.high_value_threshold_inr)}")
    if over_budget:
        reasons.append(f"it is over your {_rupees(user.default_budget_inr)} budget")
    if reasons:
        msg = (f"Total {_rupees(total)}. Because {' and '.join(reasons)}, ask the user to confirm this exact amount, "
               f"then call place_order with amount_confirmed=true.")
    else:
        msg = f"Total {_rupees(total)}, arriving in about {view.eta_min} min. Ask the user to confirm before placing."
    return PreviewOrderOutput(
        confirmation_id=conf.id, expires_at=_aware(conf.expires_at), cart=view, total_inr=total,
        delivery_address=user.address, eta_min=view.eta_min or 0,
        requires_extra_confirmation=bool(reasons), over_budget=over_budget, message=msg + unchecked_warning(user.allergens),
    )


# ---------------------------------------------------------------- place

def place_order(db: Session, user: User, confirmation_id: str, amount_confirmed: bool = False) -> PlaceOrderOutput:
    lock_cart(db, user)
    conf = db.scalar(select(Confirmation).where(Confirmation.id == confirmation_id,
                                                Confirmation.user_id == user.id))
    if conf is None:  # unknown, or someone else's: same answer
        raise TwiggyError("CONFIRMATION_NOT_FOUND", "That confirmation doesn't exist. Call preview_order first.",
                          status=404)
    if conf.used_at is not None:
        raise TwiggyError("CONFIRMATION_USED", "That confirmation was already used. Preview again to order more.",
                          status=409)
    if _aware(conf.expires_at) <= utcnow():
        raise TwiggyError("CONFIRMATION_EXPIRED", "That confirmation expired. Preview the order again.", status=410)

    cart = get_cart(db, user)
    if not cart.items or cart_hash(db, user, cart) != conf.cart_hash:
        raise TwiggyError("CART_CHANGED", "The cart or delivery details changed after the preview. Preview it again "
                                          "and re-confirm.",
                          status=409)
    view = cart_view(db, user, cart)
    _refuse_blocking(view)  # the profile or the restaurant may have changed since the preview
    if conf.high_value and not amount_confirmed:
        raise TwiggyError("AMOUNT_NOT_CONFIRMED", f"The user must confirm the amount {_rupees(conf.total_inr)} "
                                                  f"before this order can be placed.", status=422)

    # Single use, even under concurrent requests: only one UPDATE can flip used_at.
    now = utcnow()
    res = db.execute(update(Confirmation).where(Confirmation.id == conf.id, Confirmation.used_at.is_(None))
                     .values(used_at=now))
    if res.rowcount != 1:
        raise TwiggyError("CONFIRMATION_USED", "That confirmation was already used.", status=409)

    restaurant = db.get(Restaurant, cart.restaurant_id)
    order = Order(
        user_id=user.id, restaurant_id=restaurant.id, confirmation_id=conf.id, status="PLACED",
        items=[line.model_dump() for line in view.items], total_inr=view.total_inr,
        eta_min=cart_eta(user, restaurant, [i.dish for i in cart.items]),
        delivery_address=user.address, created_at=now,
    )
    order.events.append(OrderEvent(status="PLACED", at=now))
    db.add(order)
    db.flush()
    people.tag_order(db, user, order)
    cart.items.clear()
    cart.restaurant_id = None
    db.flush()
    return PlaceOrderOutput(message=f"Order placed with {restaurant.name}: {_rupees(order.total_inr)}, "
                                    f"arriving in about {order.eta_min} min.",
                            order=order_view(db, order))


# ---------------------------------------------------------------- progress, track, cancel

def _step_seconds() -> int:
    return max(1, get_settings().order_step_seconds)


def advance(db: Session, order: Order, now: datetime | None = None) -> Order:
    """Bring the order's status up to date. Each step takes ORDER_STEP_SECONDS (simulated kitchen)."""
    if order.status in ("DELIVERED", "CANCELLED"):
        return order
    now = now or utcnow()
    placed = _aware(order.created_at)
    step = _step_seconds()
    reached = min(len(FLOW) - 1, int((now - placed).total_seconds() // step))
    have = {e.status for e in order.events}
    for i in range(1, reached + 1):
        if FLOW[i] not in have:
            order.events.append(OrderEvent(status=FLOW[i], at=placed + timedelta(seconds=i * step)))
    order.status = FLOW[max(reached, FLOW.index(order.status))]
    db.flush()
    return order


def order_view(db: Session, order: Order) -> OrderView:
    r = db.get(Restaurant, order.restaurant_id)
    history = sorted(order.events, key=lambda e: (_aware(e.at), e.id or 0))
    return OrderView(
        order_id=order.id, status=order.status, restaurant_id=order.restaurant_id,
        restaurant_name=r.name if r else order.restaurant_id,
        items=[CartLine(**i) for i in order.items], total_inr=order.total_inr, eta_min=order.eta_min,
        placed_at=_aware(order.created_at),
        history=[OrderEventOut(status=e.status, at=_aware(e.at)) for e in history],
        cancellable=order.status in CANCELLABLE,
    )


def get_order(db: Session, user: User, order_id: str | None = None) -> Order:
    if order_id:
        order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    else:
        order = db.scalar(select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc()).limit(1))
    if order is None:
        raise NotFound("Order" if order_id else "You have no orders yet. An order")
    return advance(db, order)


def minutes_remaining(order: Order, now: datetime | None = None) -> int | None:
    """Remaining delivery minutes, scaled to the simulated progress."""
    if order.status == "CANCELLED":
        return None
    if order.status == "DELIVERED":
        return 0
    elapsed = ((now or utcnow()) - _aware(order.created_at)).total_seconds()
    progress = min(1.0, elapsed / (_step_seconds() * (len(FLOW) - 1)))
    return max(1, math.ceil(order.eta_min * (1 - progress)))


def track_order(db: Session, user: User, order_id: str | None = None) -> TrackOrderOutput:
    order = get_order(db, user, order_id)
    return TrackOrderOutput(order=order_view(db, order), minutes_remaining=minutes_remaining(order))


def list_orders(db: Session, user: User) -> list[OrderView]:
    orders = db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc())).all()
    return [order_view(db, advance(db, o)) for o in orders]


def cancel_order(db: Session, user: User, order_id: str) -> CancelOrderOutput:
    order = get_order(db, user, order_id)
    if order.status == "CANCELLED":
        raise TwiggyError("ALREADY_CANCELLED", "This order is already cancelled.", status=409)
    if order.status not in CANCELLABLE:
        label = order.status.replace("_", " ").lower()
        raise TwiggyError("NOT_CANCELLABLE", f"The order is already {label}, so it can't be cancelled now.",
                          status=409)
    order.status = "CANCELLED"
    order.events.append(OrderEvent(status="CANCELLED", at=utcnow()))
    db.flush()
    return CancelOrderOutput(message="Your order is cancelled.", order=order_view(db, order))
