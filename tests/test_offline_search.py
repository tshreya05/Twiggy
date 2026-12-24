"""When Gemini's requests for the day are used up, Genie does a plain search and says so."""

import pytest

from app.agent import offline
from app.agent.gemini import LLMError
from app.db.models import User
from app.db.session import session_scope
from app.services.auth import verify_token
from tests.test_day5_genie import FakeLLM, call, chat, names, text  # noqa: F401


def out():
    return FakeLLM(LLMError("Genie has used up its free AI requests for today.", daily_limit=True))


def said(events):
    return "".join(d["text"] for e, d in events if e == "text_delta")


def dishes(events):
    return [d for e, c in events if e == "dishes" for d in c["dishes"]]


@pytest.fixture
def asked(make_token):
    def _go(message, limit=None, **kw):
        t = make_token(**{"diet": "nonveg", "allergens": [], "city": "Chennai"} | kw)
        with session_scope() as db:
            return offline.understand(db, db.get(User, verify_token(t)), message, limit)
    return _go


def test_a_search_is_answered_with_dishes_that_can_be_added(chat, make_token):  # noqa: F811
    t = make_token(diet="nonveg", allergens=[], city="Chennai", budget=1000)
    events, conv = chat(t, "chicken biryani under 400 please", out())
    n = names(events)
    assert "error" not in n and "restaurants" in n and "cart" not in n and events[-1][1]["without_model"]
    assert "requests for today are used up" in said(events) and "chicken biryani, up to ₹400" in said(events)
    assert dishes(events) and all("Chicken Biryani" in d["name"] and d["price_inr"] <= 400 for d in dishes(events))
    # Gemini is back: it sees what was shown, and one of those dishes can be picked.
    llm = FakeLLM([call("add_to_cart", dish_id=dishes(events)[0]["dish_id"], preview=True)], [text("Ok?")])
    events, _ = chat(t, "the first one", llm, conv)
    assert "preview_ready" in names(events) and "plain search" in str(llm.seen[0])


def test_order_words_never_add_anything(chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    events, _ = chat(t, "order jeera rice", out())
    assert not {"cart", "preview_ready", "order"} & set(names(events)) and "Press Add" in said(events)


def test_diet_allergies_and_what_to_leave_out_hold(chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=["gluten"], city="Bengaluru", budget=1000)
    events, _ = chat(t, "something spicy without dairy, no peanuts, under 500", out())
    ds = dishes(events)
    assert ds and all(d["veg"] and d["spice_level"] >= 3 and d["price_inr"] <= 500 for d in ds)
    assert not any({"dairy", "peanut", "gluten"} & set(d["allergens"]) for d in ds)
    assert "without dairy or peanuts" in said(events)


def test_a_dish_they_cannot_have_is_never_passed_off_as_a_match(chat, make_token):  # noqa: F811
    t = make_token(diet="nonveg", allergens=["shellfish"], city="Chennai", budget=1000)
    events, _ = chat(t, "I want prawn curry", out())
    assert "Nothing open that you can order matches: prawn curry" in said(events)
    assert not any("Prawn" in d["name"] or "Crab" in d["name"] for d in dishes(events))


@pytest.mark.parametrize("message", ["cancel my biryani order", "where is my order?", "make it two", "the usual", "hello",
                                     "tell me a joke", "pizza", "yes"])
def test_anything_else_says_what_still_works(chat, make_token, message):  # noqa: F811
    events, _ = chat(make_token(city="Pune"), message, out())
    assert said(events) == offline.HELP and "tool_start" not in names(events)


def test_other_failures_and_a_limit_reached_midway_are_still_errors(chat, make_token):  # noqa: F811
    t = make_token(city="Pune")
    assert "error" in names(chat(t, "biryani", FakeLLM(LLMError("Try again.")))[0])
    midway = FakeLLM([call("search_restaurants", query="biryani")], LLMError("Used up.", daily_limit=True))
    assert "error" in names(chat(t, "biryani", midway)[0])


def test_understanding_a_request(asked):
    assert asked("two egg biryanis in 45 minutes").args == {"query": "egg biryani", "max_eta_min": 45}
    assert asked("some veg food, not too spicy").args == {"veg_only": True, "max_spice": 1}
    assert "veg_only" not in asked("non-veg biryani").args and "veg_only" not in asked("nonveg biryani").args
    assert asked("something sweet").args == {"query": "desserts"}
    assert asked("chinese", limit=250).args == {"query": "chinese", "max_price": 250}
    a = asked("I'm allergic to peanuts and sesame, get me a dosa")
    assert a.args == {"query": "dosa"} and a.leave_out == ["peanuts"] and a.unchecked == ["sesame"]
    assert "couldn't check for sesame" in offline.reply(a, True, False)
    a = asked("order something spicy, no onion or garlic, I am in a hurry")
    assert a.args == {"min_spice": 3} and a.unchecked == ["onion", "garlic"]
    assert asked("a jain meal, no onion or garlic", diet="jain").unchecked == []
    assert asked("25 masala dosas").args == {"query": "masala dosa"}
    assert asked("I'm hungry").in_words() == "everything open now"
    assert "in Chennai" in offline.reply(asked("biryani in Mumbai"), True, False)
    a = asked("rice without egg")
    assert a.args == {"query": "rice"} and a.leave_out == ["egg"]
    a = asked("biryani, not more than 300", limit=300)
    assert a.leave_out == [] and a.unchecked == []
    assert asked("nut-free dessert").leave_out == ["nut"]
