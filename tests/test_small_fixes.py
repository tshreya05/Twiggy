"""A "yes" with a question or an extra in it isn't consent; the delivery-time filter covers dishes, not only
restaurants; and a deployed server won't start with a login secret anyone can read in this repository."""

import pytest

from app.agent.confirm import is_affirmative
from app.config import PUBLIC_SECRETS, Settings, check_jwt_secret
from tests.test_day3 import tool


@pytest.mark.parametrize("msg", [
    "ok what's in it?", "ok how long will it take", "is that sure to be nut free?", "perfect, is it spicy?",
    "ok tell me about the other one", "yes add a coke too", "ok and one more dosa", "haan aur ek dosa",
    "ok kitna time lagega", "हाँ, कितना समय लगेगा", "हाँ और एक डोसा",
])
def test_question_or_extra_is_not_a_yes(msg):
    assert not is_affirmative(msg)


@pytest.mark.parametrize("msg", ["yes", "Yes please!", "haan kar do", "ok, place the order", "perfect, go ahead",
                                 "yes place it for ₹2,176", "that sounds good", "हाँ कर दो"])
def test_plain_yes_still_counts(msg):
    assert is_affirmative(msg)


@pytest.mark.parametrize("city", ["Pune", "Bengaluru", "Mumbai"])
def test_delivery_time_filter_counts_only_dishes_that_arrive_in_time(client, make_token, city):
    t = make_token(diet="nonveg", allergens=[], city=city)
    ok, out = tool(client, t, "search_restaurants", max_eta_min=30, open_now_only=True, limit=50)
    assert ok and out["restaurants"]
    for r in out["restaurants"]:
        dishes = tool(client, t, "get_menu", restaurant_id=r["restaurant_id"])[1]["dishes"]
        quick = [d for d in dishes if d["eta_min"] <= 30]
        assert len(quick) == r["matching_dish_count"] > 0
        assert min(d["price_inr"] for d in quick) == r["cheapest_dish_inr"]


def test_menu_eta_is_what_the_cart_says(client, make_token):
    t = make_token(diet="nonveg", allergens=[], city="Pune")
    slowest = max(tool(client, t, "get_menu", restaurant_id="R089")[1]["dishes"], key=lambda d: d["prep_time_min"])
    ok, out = tool(client, t, "add_to_cart", dish_id=slowest["dish_id"])
    assert ok and out["cart"]["eta_min"] == slowest["eta_min"]


@pytest.mark.parametrize("secret", [*PUBLIC_SECRETS, "", "  "])
def test_deployed_server_refuses_a_public_secret(monkeypatch, secret):
    monkeypatch.setenv("JWT_SECRET", secret)
    s = Settings(_env_file=None)
    check_jwt_secret(s, {})  # local development: a warning only
    for host in ("VERCEL", "RENDER"):
        with pytest.raises(RuntimeError, match="JWT_SECRET"):
            check_jwt_secret(s, {host: "1"})


def test_deployed_server_accepts_its_own_secret(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "a-long-random-value-nobody-else-knows-123456")
    check_jwt_secret(Settings(_env_file=None), {"VERCEL": "1"})
