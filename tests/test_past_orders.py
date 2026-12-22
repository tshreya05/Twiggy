""""Get me the usual": Genie's look at the user's own past orders (app/services/history.py)."""

import json
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.agent import genie
from app.db.models import Confirmation, Dish, Order, Restaurant, User, utcnow
from app.db.session import session_scope
from app.mcp.server import mcp
from app.services.auth import create_user
from app.services.history import past_orders
from tests.test_day5_genie import FakeLLM, all_text_sent, call, chat, names, text, tool_ends  # noqa: F401

JEERA, PANEER = "D2208", "D2220"  # both from R089 Spice Express 89, Pune; PANEER contains dairy


def new_user(**kw) -> str:
    with session_scope() as db:
        return create_user(db, **{"diet": "veg", "allergens": [], "city": "Pune", "budget": 500, **kw}).id


def ordered(user_id: str, *dish_ids: str, days_ago: int = 1, quantity: int = 1, status: str = "DELIVERED") -> None:
    with session_scope() as db:
        dishes = [db.get(Dish, d) for d in dish_ids]
        at, total = utcnow() - timedelta(days=days_ago), sum(d.price_inr * quantity for d in dishes)
        conf = Confirmation(id=f"cnf_{uuid.uuid4().hex}", user_id=user_id, cart_hash="x", total_inr=total,
                            expires_at=at, used_at=at)
        db.add(conf)
        db.flush()
        db.add(Order(user_id=user_id, restaurant_id=dishes[0].restaurant_id, confirmation_id=conf.id, status=status,
                     items=[{"dish_id": d.id, "name": d.name, "quantity": quantity, "unit_price_inr": d.price_inr,
                             "line_total_inr": d.price_inr * quantity} for d in dishes],
                     total_inr=total, eta_min=30, created_at=at))


def history_of(user_id: str) -> dict:
    with session_scope() as db:
        return past_orders(db, db.get(User, user_id))


def test_most_ordered_comes_first_whatever_was_ordered_last():
    u = new_user()
    ordered(u, PANEER, days_ago=9)
    ordered(u, PANEER, days_ago=5, quantity=2)
    ordered(u, JEERA, days_ago=1)
    h = history_of(u)
    assert [(d["dish_id"], d["times_ordered"]) for d in h["most_ordered"]] == [(PANEER, 2), (JEERA, 1)]
    assert h["most_ordered"][0]["quantity"] == 2  # as in the latest order that had it
    assert h["most_ordered"][0]["can_order_now"] is True
    assert h["recent_orders"][0]["items"][0]["dish_id"] == JEERA


def test_a_tie_goes_to_the_most_recent():
    u = new_user()
    ordered(u, PANEER, days_ago=5)
    ordered(u, JEERA, days_ago=2)
    assert history_of(u)["most_ordered"][0]["dish_id"] == JEERA


def test_cancelled_orders_and_other_users_do_not_count():
    u, other = new_user(), new_user()
    ordered(u, PANEER, status="CANCELLED")
    ordered(other, JEERA)
    assert history_of(u) == {"orders_counted": 0, "most_ordered": [], "recent_orders": []}


@pytest.mark.parametrize("change, expected", [
    ({"allergens": ["dairy"]}, "contains dairy"),
    ({"city": "Mumbai"}, "now orders in Mumbai"),
])
def test_a_changed_profile_rules_out_an_old_favourite(change, expected):
    u = new_user()
    ordered(u, PANEER)
    with session_scope() as db:
        for k, v in change.items():
            setattr(db.get(User, u), k, v)
    top = history_of(u)["most_ordered"][0]
    assert top["can_order_now"] is False and expected in top["problem"]


def test_a_closed_restaurant_is_reported():
    with session_scope() as db:
        r = next(r for r in db.scalars(select(Restaurant)) if not r.open)
        dish = db.scalar(select(Dish.id).where(Dish.restaurant_id == r.id))
        name, city = r.name, r.city
    u = new_user(diet="nonveg", city=city)
    ordered(u, dish)
    top = history_of(u)["most_ordered"][0]
    assert top["can_order_now"] is False and f"{name} is closed" in top["problem"]


def user_id_of(client, token) -> str:
    from app.services.auth import verify_token
    return verify_token(token)


def test_the_usual_fills_the_cart_and_still_waits_for_a_yes(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    ordered(user_id_of(client, t), JEERA)
    llm = FakeLLM(
        # A misbehaving model: asks for someone else's history, and tries to place in the same turn.
        [call("past_orders", user_id="someone-else")],
        [call("add_to_cart", dish_id=JEERA, quantity=1, mode="set")],
        [call("preview_order")],
        [call("place_order", confirmation_id="x")],
        [text("Your usual Jeera Rice from Spice Express 89 is ₹272. Shall I place it?")],
    )
    events, _ = chat(t, "get me the usual", llm)
    assert '"orders_counted": 1' in all_text_sent(llm)
    assert "preview_ready" in names(events) and "order" not in names(events)
    assert [d["ok"] for d in tool_ends(events)] == [True, True, True, False]
    assert "delivery_address" not in json.dumps(tool_ends(events)[0])


def test_an_old_favourite_that_is_now_unsafe_cannot_be_added(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=["dairy"], city="Pune")
    ordered(user_id_of(client, t), PANEER)
    llm = FakeLLM([call("past_orders")], [call("add_to_cart", dish_id=PANEER, quantity=1)], [text("It has dairy.")])
    events, _ = chat(t, "the usual please", llm)
    assert tool_ends(events)[0]["result"]["most_ordered"][0]["can_order_now"] is False
    assert tool_ends(events)[1]["ok"] is False  # the cart refuses it even if the model ignores the warning


async def _mcp_names():
    return [t.name for t in await mcp.list_tools()]


def test_the_mcp_server_still_has_exactly_8_tools():
    import anyio
    exposed = anyio.run(_mcp_names)
    assert len(exposed) == 8 and genie.PAST_ORDERS["name"] not in exposed
