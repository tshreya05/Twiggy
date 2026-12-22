"""Genie adds nothing the user hasn't asked for or agreed to, in English, Hinglish or Hindi. The scripted
model here always tries to add; code decides."""

import pytest

from app.agent.confirm import asks_to_add, asks_to_cancel, is_affirmative, only_looking
from tests.test_day5_genie import FakeLLM, call, chat, names, text, tool_ends  # noqa: F401

DISH = "D2208"  # Spice Express 89, Pune


def add(**kw):
    return [call("add_to_cart", **({"dish_id": DISH, "preview": True} | kw))]


def added(events):
    return any(e == "cart" for e, _ in events)


@pytest.mark.parametrize("message", [
    "I want something healthy", "get me a snack", "chicken biryani for two", "मुझे कुछ healthy चाहिए जो 250 के under हो।",
    "नहीं मुझे तुम chaat point 23 से options दिखाओ।", "don't order anything, just show me", "what's good here?"])
def test_nothing_is_added_unasked(client, chat, make_token, message):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    show = [call("get_menu", restaurant_id="R089")]
    _, conv = chat(t, "hi", FakeLLM(show, [text("Try the Jeera Rice?")]))  # shown before, still not chosen
    fresh, _ = chat(t, message, FakeLLM(show, add(), [text("Shall I add it?")]))
    assert not added(fresh) and "GATE" in tool_ends(fresh)[-1]["error"]
    if only_looking(message):
        again, _ = chat(t, message, FakeLLM(add(), [text("Shall I add it?")]), conv)
        assert not added(again)


@pytest.mark.parametrize("pick", ["yes", "yes, add it", "the jeera rice", "हाँ", "हाँ जी, डाल दो", "ठीक है"])
def test_a_dish_shown_earlier_can_be_picked(client, chat, make_token, pick):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    _, conv = chat(t, "something with rice", FakeLLM([call("get_menu", restaurant_id="R089")], [text("Jeera Rice?")]))
    events, _ = chat(t, pick, FakeLLM(add(), [text("₹272. Place it?")]), conv)
    assert "preview_ready" in names(events) and "order" not in names(events)
    events, _ = chat(t, "हाँ, ऑर्डर कर दो", FakeLLM([call("place_order")], [text("Done.")]), conv)
    assert "order" in names(events)


def test_a_yes_does_not_pick_a_dish_never_shown(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    events, _ = chat(t, "yes", FakeLLM(add(), [text("Add what?")]))
    assert not added(events)


def test_changing_the_cart_still_works(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=2000)
    _, conv = chat(t, "add jeera rice", FakeLLM(add(), [text("Added.")]))
    for message, args in (("make it two", {"quantity": 2, "mode": "set"}), ("remove it", {"quantity": 0, "mode": "set"})):
        events, _ = chat(t, message, FakeLLM(add(preview=False, **args), [text("Done.")]), conv)
        assert added(events), message


def test_yes_after_new_suggestions_does_not_place_the_older_order(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    _, conv = chat(t, "order jeera rice", FakeLLM(add(), [text("Place it?")]))
    chat(t, "show me something else", FakeLLM([call("search_restaurants")], [text("Dosa instead?")]), conv)
    events, _ = chat(t, "yes", FakeLLM([call("place_order")], [text("Which one?")]), conv)
    assert "order" not in names(events)


def test_every_open_restaurant_listed_comes_with_dishes(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    events, _ = chat(t, "all", FakeLLM([call("search_restaurants", limit=50)], [text("Here.")]))
    listed = next(d for e, d in events if e == "restaurants")["restaurants"]
    menus = [d["restaurant_id"] for e, d in events if e == "dishes"]
    assert menus == [r["restaurant_id"] for r in listed if r["is_open"]] and len(menus) > 8


def test_hindi_words():
    for m in ("हाँ", "हां जी", "ठीक है", "कर दो"):
        assert is_affirmative(m), m
    for m in ("नहीं", "जी नहीं", "हाँ लेकिन रायता हटा दो", "रुको", "बदल दो", "हाथी"):
        assert not is_affirmative(m), m
    assert asks_to_cancel("ऑर्डर कैंसल कर दो") and not is_affirmative("ऑर्डर कैंसल कर दो")
    assert asks_to_add("एक मसाला डोसा ऑर्डर करो") and not asks_to_add("मसाला डोसा चाहिए")
