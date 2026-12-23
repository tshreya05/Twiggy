"""The user's cart. State lives in the database, never in chat history.

Rules enforced here, in code (the model never decides them):
- a dish that breaks the user's allergens or diet is rejected, and the cart is unchanged;
- a closed restaurant takes no new dishes;
- one restaurant per cart (switching needs clear_cart_first);
- at most MAX_QUANTITY of one dish.
Going over the budget is not rejected here: it shows as a `budget` violation on the cart, and
preview_order (Day 3) refuses to issue a confirmation while it stands.
"""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.models import Cart, CartItem, Dish, Restaurant, User
from app.schemas.tools import AddToCartOutput, CartLine, CartView, Violation
from app.services import geo
from app.services.allergens import unchecked_warning
from app.services.errors import NotFound, TwiggyError
from app.services.guardrails import dish_violations

MAX_QUANTITY = 10


def get_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def lock_cart(db: Session, user: User) -> None:
    """Make other place_order calls on this cart wait until this transaction ends. Call it before reading the cart,
    so what is read afterwards is up to date. A no-op UPDATE rather than SELECT ... FOR UPDATE, which SQLite ignores."""
    db.execute(update(Cart).where(Cart.user_id == user.id).values(restaurant_id=Cart.restaurant_id)
               .execution_options(synchronize_session=False))


def clear_cart(db: Session, user: User) -> None:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is not None:
        cart.items.clear()
        cart.restaurant_id = None
        db.flush()


def cart_eta(user: User, restaurant: Restaurant, dishes: list[Dish]) -> int:
    """ETA for a cart: the slowest of the restaurant's typical prep and each dish's prep, plus travel."""
    prep = max([restaurant.prep_time_min, *(d.prep_time_min for d in dishes)])
    return geo.eta_minutes(prep, geo.road_distance_km(user.lat, user.lng, restaurant.lat, restaurant.lng))


def cart_view(db: Session, user: User, cart: Cart | None = None) -> CartView:
    cart = cart or get_cart(db, user)
    items = sorted(cart.items, key=lambda i: i.id)
    restaurant = db.get(Restaurant, cart.restaurant_id) if cart.restaurant_id and items else None

    lines: list[CartLine] = []
    violations: list[Violation] = []
    for it in items:
        d = it.dish
        lines.append(CartLine(dish_id=d.id, name=d.name, quantity=it.quantity, unit_price_inr=d.price_inr,
                              line_total_inr=d.price_inr * it.quantity))
        # The profile may have changed since the dish was added, so re-check every time.
        for kind, msg in dish_violations(user, d):
            violations.append(Violation(kind=kind, message=msg, dish_id=d.id))
    total = sum(line.line_total_inr for line in lines)
    if restaurant is not None and not restaurant.open:
        violations.append(Violation(kind="closed_restaurant", message=f"{restaurant.name} is closed right now"))
    if total > user.default_budget_inr:
        violations.append(Violation(kind="budget",
                                    message=f"Cart total ₹{total:,} is over your budget of ₹{user.default_budget_inr:,}"))
    return CartView(
        restaurant_id=restaurant.id if restaurant else None,
        restaurant_name=restaurant.name if restaurant else None,
        items=lines, total_inr=total, budget_inr=user.default_budget_inr,
        eta_min=cart_eta(user, restaurant, [i.dish for i in items]) if restaurant else None,
        valid=not violations, violations=violations,
    )


def add_to_cart(db: Session, user: User, dish_id: str, quantity: int = 1, mode: str = "increment",
                clear_cart_first: bool = False) -> AddToCartOutput:
    if mode not in ("increment", "set"):
        raise TwiggyError("INVALID_MODE", "mode must be 'increment' or 'set'", status=422)
    if quantity < 0:
        raise TwiggyError("INVALID_QUANTITY", "Quantity can't be negative.", status=422)
    dish = db.get(Dish, dish_id)
    if dish is None:
        raise NotFound(f"Dish {dish_id}")
    cart = get_cart(db, user)
    existing = next((i for i in cart.items if i.dish_id == dish.id), None)

    # Removal: set to 0.
    if mode == "set" and quantity == 0:
        if existing is None:
            raise TwiggyError("NOT_IN_CART", f"'{dish.name}' is not in your cart.", status=404)
        cart.items.remove(existing)
        if not cart.items:
            cart.restaurant_id = None
        db.flush()
        return AddToCartOutput(message=f"Removed {dish.name} from your cart.", cart=cart_view(db, user, cart))

    if quantity == 0:
        raise TwiggyError("INVALID_QUANTITY", "Quantity must be at least 1.", status=422)

    # Guardrails. Any failure leaves the cart exactly as it was.
    v = dish_violations(user, dish)
    if v:
        kind, msg = v[0]
        raise TwiggyError(kind.upper(), msg, status=422)
    restaurant = dish.restaurant
    if restaurant.city != user.city:
        raise TwiggyError("WRONG_CITY", f"{restaurant.name} is in {restaurant.city}; you're ordering in {user.city}.",
                          status=422)
    if not restaurant.open:
        raise TwiggyError("CLOSED_RESTAURANT", f"{restaurant.name} is closed right now and isn't taking orders.",
                          status=422)
    switching = bool(cart.items) and cart.restaurant_id != restaurant.id
    if switching and not clear_cart_first:
        current = db.get(Restaurant, cart.restaurant_id)
        raise TwiggyError("DIFFERENT_RESTAURANT",
                          f"Your cart has dishes from {current.name if current else 'another restaurant'}. "
                          f"Clear it first to order from {restaurant.name}.", status=409)
    base = 0 if (clear_cart_first or existing is None) else existing.quantity
    target = quantity if mode == "set" else base + quantity
    if target > MAX_QUANTITY:
        raise TwiggyError("QUANTITY_LIMIT", f"At most {MAX_QUANTITY} of one dish per order.", status=422)

    if clear_cart_first:
        cart.items.clear()
        db.flush()
        existing = None
    if existing is None:
        cart.items.append(CartItem(dish_id=dish.id, quantity=target))
    else:
        existing.quantity = target
    cart.restaurant_id = restaurant.id
    db.flush()
    db.refresh(cart)
    view = cart_view(db, user, cart)
    msg = f"{dish.name} is in your cart ({target})."
    if any(x.kind == "budget" for x in view.violations):
        msg += f" Note: the cart is now over your ₹{user.default_budget_inr:,} budget."
    return AddToCartOutput(message=msg + unchecked_warning(user.allergens), cart=view)
