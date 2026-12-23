"""What a user has ordered before, for "get me the usual" and "reorder my last one".

Genie only: this is not one of the MCP server's 8 tools. It reads one user's own orders and changes nothing.
Every dish is checked against today's profile, prices and opening, so an old order can't bring back a dish
the user has since ruled out. Adding it still goes through add_to_cart, which enforces the same rules again.
"""

from datetime import timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Dish, Order, OrderPerson, Restaurant, User
from app.services import people
from app.services.guardrails import dish_violations

LOOK_BACK = 50  # orders
IST = timezone(timedelta(hours=5, minutes=30))


def _problem(user: User, dish: Dish | None, restaurant: Restaurant | None) -> str | None:
    """Why this dish can't be ordered now, or None."""
    if dish is None or restaurant is None:
        return "no longer on the menu"
    found = dish_violations(user, dish)
    if found:
        return "; ".join(message for _, message in found)
    if restaurant.city != user.city:
        return f"{restaurant.name} is in {restaurant.city}, and the user now orders in {user.city}"
    if not restaurant.open:
        return f"{restaurant.name} is closed"
    return None


def past_orders(db: Session, user: User, favourites: int = 3, recent: int = 3) -> dict:
    """The most-ordered dishes of the person being ordered for (ties: the most recent first) and latest orders. Cancelled ones don't count."""
    who = people.active_id(db, user)  # each person has their own usual
    theirs = (OrderPerson.order_id.is_(None) if who == people.ME else OrderPerson.person_id == who)
    orders = list(db.scalars(select(Order).outerjoin(OrderPerson, OrderPerson.order_id == Order.id)
                             .where(Order.user_id == user.id, Order.status != "CANCELLED", theirs)
                             .order_by(Order.created_at.desc()).limit(LOOK_BACK)))
    ids = {line["dish_id"] for o in orders for line in o.items}
    dishes = {d.id: d for d in db.scalars(select(Dish).where(Dish.id.in_(ids)))} if ids else {}
    places = {r.id: r for r in db.scalars(select(Restaurant).where(
        Restaurant.id.in_({o.restaurant_id for o in orders})))} if orders else {}

    def day(o: Order) -> str:
        at = o.created_at if o.created_at.tzinfo else o.created_at.replace(tzinfo=timezone.utc)
        return at.astimezone(IST).strftime("%d %b %Y")

    def dish_now(o: Order, line: dict) -> dict:
        dish, place = dishes.get(line["dish_id"]), places.get(o.restaurant_id)
        problem = _problem(user, dish, place)
        out = {"dish_id": line["dish_id"], "name": line["name"], "quantity": line["quantity"],
               "price_now_inr": dish.price_inr if dish else None, "can_order_now": problem is None}
        if problem:
            out["problem"] = problem
        return out

    # Orders are newest first, so the first time a dish appears is its latest order; sorting keeps that order in ties.
    times: dict[str, int] = {}
    latest: dict[str, tuple[Order, dict]] = {}
    for o in orders:
        for line in o.items:
            times[line["dish_id"]] = times.get(line["dish_id"], 0) + 1
            latest.setdefault(line["dish_id"], (o, line))
    top = sorted(latest, key=lambda d: -times[d])[:favourites]

    def place_of(o: Order) -> dict:
        r = places.get(o.restaurant_id)
        return {"restaurant_id": o.restaurant_id, "restaurant_name": r.name if r else "a restaurant that has closed"}

    return {
        "orders_counted": len(orders),
        "most_ordered": [{**dish_now(*latest[d]), **place_of(latest[d][0]), "times_ordered": times[d],
                          "last_ordered": day(latest[d][0])} for d in top],
        "recent_orders": [{**place_of(o), "ordered": day(o), "total_then_inr": o.total_inr,
                           "items": [dish_now(o, line) for line in o.items]} for o in orders[:recent]],
    }
