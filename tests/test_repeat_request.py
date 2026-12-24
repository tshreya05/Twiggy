"""Asking for the same food again in a chat gives the earlier answer without a model request, on fresh results."""

import pytest

from app.agent import repeat
from app.db.models import Dish
from app.db.session import session_scope
from tests.test_day5_genie import FakeLLM, call, chat, names, text  # noqa: F401
from tests.test_offline_search import dishes, said


def calls(events):
    return events[-1][1]["usage"]["model_calls"]


@pytest.fixture
def looked(chat, make_token):  # noqa: F811
    """A chat that asked for biryani, then for something else."""
    t = make_token(diet="nonveg", allergens=[], city="Chennai", budget=1000)
    first, conv = chat(t, "chicken biryani", FakeLLM([call("search_restaurants", query="chicken biryani")], [text("Try Desi House 12.")]))
    chat(t, "show me something new", FakeLLM([call("search_restaurants", cuisine="Chinese")], [text("Kung Pao Chicken?")]), conv)
    return t, conv, first


def cards(events):
    return [(e, d) for e, d in events if e in ("restaurants", "dishes")]


@pytest.mark.parametrize("again", ["chicken biryani", "ok let's go back to the chicken biryanis", "Actually, show me chicken biryani again please"])
def test_the_same_request_gives_the_same_answer_for_free(chat, looked, again):  # noqa: F811
    t, conv, first = looked
    events, _ = chat(t, again, FakeLLM(), conv)
    assert calls(events) == 0 and said(events) == "Try Desi House 12." and cards(events) == cards(first) != []
    # The next message goes on from it as usual.
    llm = FakeLLM([call("add_to_cart", dish_id=dishes(events)[0]["dish_id"], preview=True)])
    events, _ = chat(t, "add the first one", llm, conv)
    assert "preview_ready" in names(events) and llm.seen[0][-2]["parts"][0]["text"] == "Try Desi House 12."


@pytest.mark.parametrize("other", ["chicken biryani under 300", "chicken biryani for two", "veg biryani", "cheaper chicken biryani",
                                   "chicken biryani without egg", "order chicken biryani", "show me something new"])
def test_a_different_request_is_asked_afresh(chat, looked, other):  # noqa: F811
    t, conv, _ = looked
    events, _ = chat(t, other, FakeLLM([text("Fresh.")]), conv)
    assert calls(events) == 1 and said(events) == "Fresh."


def test_a_changed_price_is_asked_afresh(chat, looked):  # noqa: F811
    t, conv, first = looked
    with session_scope() as db:
        d = db.get(Dish, dishes(first)[0]["dish_id"])
        old, d.price_inr = d.price_inr, d.price_inr + 7
    try:
        events, _ = chat(t, "chicken biryani", FakeLLM([text("Fresh.")]), conv)
    finally:
        with session_scope() as db:
            db.get(Dish, d.id).price_inr = old
    assert calls(events) == 1 and names(events).count("tool_start") == 0


def test_a_changed_profile_or_another_chat_is_asked_afresh(client, chat, looked, make_token):  # noqa: F811
    t, conv, _ = looked
    events, _ = chat(t, "chicken biryani", FakeLLM([text("Fresh.")]))
    assert calls(events) == 1
    h = {"Authorization": f"Bearer {t}"}
    r = client.put("/api/me", headers=h, json={**client.get("/api/me", headers=h).json(), "default_budget_inr": 300})
    assert r.status_code == 200, r.text
    events, _ = chat(t, "chicken biryani", FakeLLM([text("Fresh.")]), conv)
    assert calls(events) == 1


def test_a_turn_that_did_more_than_search_is_not_kept(chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    _, conv = chat(t, "jeera rice please", FakeLLM([call("search_restaurants", query="jeera rice"), call("view_cart")], [text("Here.")]))
    events, _ = chat(t, "jeera rice please", FakeLLM([text("Fresh.")]), conv)
    assert calls(events) == 1


def test_key():
    k = repeat.key
    assert k("I want chaat", None) == k("chaats again!", None) == k("ok, back to chaat", None) != k("chaat", 300)
    assert k("paneer not chicken", None) != k("chicken not paneer", None) and k("chaat no peanuts", None) != k("chaat peanuts", None)
    for m in ("something cheaper", "another chaat", "the second one", "is it spicy", "ok", "show me"):
        assert k(m, None) is None, m
