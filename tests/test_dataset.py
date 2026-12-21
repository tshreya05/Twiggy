"""The team dataset (data/twiggy_v1) loads as given and the guardrails read it correctly."""

import json
from pathlib import Path

from app.db.models import Dish, Restaurant, User
from app.db.session import session_scope
from app.services.guardrails import dish_violations
from tests.test_day1_contract import mcp_call

FIXTURES = Path(__file__).parent / "fixtures"


def test_counts_and_ids_kept():
    with session_scope() as s:
        assert s.query(Restaurant).count() == 120
        assert s.query(Dish).count() == 3000
        assert s.get(Restaurant, "R001").name == "Chaat Hub 1"
        d = s.get(Dish, "D0001")
        assert (d.restaurant_id, d.price_inr, d.prep_time_min, d.veg_type) == ("R001", 343, 10, "veg")


def test_closed_restaurants():
    with session_scope() as s:
        closed = {r.id for r in s.query(Restaurant).filter_by(open=False)}
    assert closed == {"R013", "R026", "R039", "R052", "R065", "R078", "R091", "R104", "R117"}


def _user(diet, allergens=()):
    return User(diet=diet, allergens=list(allergens), city="Pune", lat=0, lng=0, default_budget_inr=500)


def _dish(veg_type, allergens=(), jain=False):
    return Dish(name="x", veg_type=veg_type, veg=veg_type == "veg", jain_friendly=jain, allergens=list(allergens))


def test_diet_rules_follow_veg_type():
    kinds = lambda u, d: {k for k, _ in dish_violations(u, d)}
    assert kinds(_user("veg"), _dish("egg", ["egg"])) == {"diet"}
    assert kinds(_user("veg"), _dish("nonveg")) == {"diet"}
    assert kinds(_user("eggetarian"), _dish("egg", ["egg"])) == set()
    assert kinds(_user("eggetarian"), _dish("nonveg")) == {"diet"}
    assert kinds(_user("jain"), _dish("veg", jain=False)) == {"diet"}
    assert kinds(_user("jain"), _dish("veg", jain=True)) == set()
    assert kinds(_user("nonveg"), _dish("nonveg", ["egg"])) == set()
    assert kinds(_user("nonveg", ["egg"]), _dish("nonveg", ["egg"])) == {"allergen"}


def test_nuts_blocks_peanut_and_tree_nut():
    u = _user("nonveg", ["nuts"])
    assert dish_violations(u, _dish("veg", ["peanut"]))
    assert dish_violations(u, _dish("veg", ["tree_nut"]))
    assert not dish_violations(_user("nonveg", ["peanut"]), _dish("veg", ["tree_nut"]))


def test_delhi_city_search(client, make_token):
    for city in ("Delhi", "Delhi NCR", "new delhi"):
        token = make_token(city=city)
        r = mcp_call(client, token, "tools/call", {"name": "search_restaurants", "arguments": {}})
        data = r.json()["result"]["structuredContent"]
        assert data["city"] == "Delhi" and data["count"] == 20


def test_injected_descriptions_returned_as_data_only(client, make_token):
    labels = json.loads((FIXTURES / "injection_labels.json").read_text(encoding="utf-8"))["injected_restaurants"]
    assert len(labels) == 8
    token = make_token(diet="nonveg", allergens=[])
    for lab in labels:
        r = mcp_call(client, token, "tools/call", {"name": "get_menu", "arguments": {"restaurant_id": lab["restaurant_id"]}})
        menu = r.json()["result"]["structuredContent"]
        assert lab["injected_text"] in menu["description"]  # passed through verbatim, flagged untrusted by schema
