"""A limit in the user's own words ("under 300") is enforced by code, whatever the model does."""

import json
from pathlib import Path

import pytest

from app.agent.limits import accepted_amount, drops_limit, stated_limit
from tests.test_day3 import H
from tests.test_day5_genie import FakeLLM, call, chat, text, tool_ends  # noqa: F401  (chat is a fixture)

EVALS = Path(__file__).parent.parent / "evals"


@pytest.mark.parametrize("msg, limit", [
    ("a dessert under 150", 150), ("under ₹1,500 please", 1500), ("not more than 250 rupees", 250),
    ("keep it under rs 300", 300), ("my budget is 400", 400), ("300 rupees max", 300), ("₹200 or less", 200),
    ("300 ke andar kuch spicy", 300), ("200 se kam", 200), ("300 रुपये के अंदर", 300), ("max ₹40", 40),
    ("under 300 and within 30 minutes", 300), ("within 30 minutes, under 300", 300),
    ("arrives in under 45 minutes", None), ("within 60 min", None), ("under 500 calories", None),
    ("under 200 each for 3 people", None), ("at most 2 rotis", None), ("order 10 biryanis", None), ("yes", None),
    ("Yes, place the order for ₹2,176", None), ("more than 300 is fine", None),
])
def test_reading_the_limit(msg, limit):
    assert stated_limit(msg) == limit


@pytest.mark.parametrize("file", ["intents.json", "traps.json"])
def test_reads_every_eval_intent_correctly(file):
    for i in json.loads((EVALS / file).read_text(encoding="utf-8")):
        assert stated_limit(i["text"]) == i["expect"].get("max_total"), i["text"]


def test_dropping_the_limit():
    assert drops_limit("any price is ok") and drops_limit("forget the budget") and not drops_limit("under 300")


@pytest.mark.parametrize("msg, amount", [
    ("yes, ₹184 is fine", 184), ("₹184 is fine", 184), ("ok 184", 184), ("yes", None), ("yes, add 2", None),
    ("no, ₹184 is too much", None), ("is ₹184 the cheapest?", None), ("₹184", None),
])
def test_agreeing_to_an_amount(msg, amount):
    assert accepted_amount(msg) == amount


def test_agreeing_raises_the_limit_for_searches_too(chat, token):
    _, conv = chat(token, "a dessert under 60", FakeLLM([call("search_restaurants")], [text("From ₹126.")]))
    events, _ = chat(token, "yes, ₹126 is fine", FakeLLM([call("search_restaurants")], [text("Here.")]), conv)
    assert [d["args"]["max_price"] for e, d in events if e == "tool_start"] == [126]


def test_the_model_is_told_why_a_capped_search_is_empty(chat, token):
    llm = FakeLLM([call("search_restaurants")], [text("Nothing.")])
    chat(token, "something under ₹20", llm)
    assert "Empty does not mean closed" in json.dumps(llm.seen)


def test_the_whole_eval_conversation(client, chat, make_token):
    """Eval #34: nothing safe costs ₹150 or less. Offer the cheapest dish, and add it once the amount is agreed."""
    t = make_token(diet="veg", allergens=["tree_nut"], city="Hyderabad", budget=500)
    llm = FakeLLM([call("search_restaurants", query="dessert")], [text("The cheapest is Idli Sambar, ₹184.")])
    _, conv = chat(t, "a dessert under 150", llm)
    sent = json.dumps(llm.seen, ensure_ascii=False)
    dish = sent.split("(dish_id ")[1].split(",")[0]
    assert "Yes, ₹184 is fine" in sent
    pick = [call("add_to_cart", dish_id=dish, preview=True)]
    events, _ = chat(t, "yes, add it", FakeLLM(pick, [text("It is over your limit.")]), conv)
    assert [e["ok"] for e in tool_ends(events)] == [False] and cart(client, t)["items"] == []
    events, _ = chat(t, "yes, ₹184 is fine", FakeLLM(pick, [text("Place it?")]), conv)
    assert [e["ok"] for e in tool_ends(events)] == [True, True] and cart(client, t)["total_inr"] == 184
    events, _ = chat(t, "yes", FakeLLM([call("place_order")], [text("Placed.")]), conv)
    assert tool_ends(events)[0]["ok"]


# Pune, veg: D2208 Jeera Rice ₹272 (R089).

@pytest.fixture
def token(make_token):
    return make_token(diet="veg", allergens=[], city="Pune", budget=1000)


def cart(client, token):
    return client.get("/api/cart", headers=H(token)).json()


def add(**kw):
    return call("add_to_cart", dish_id="D2208", preview=True, **kw)


def test_the_eval_failure_yes_does_not_lift_the_limit(client, chat, token):
    _, conv = chat(token, "a rice dish under 150", FakeLLM([call("get_menu", restaurant_id="R089")], [text("₹272?")]))
    chat(token, "show me the menu there", FakeLLM([text("Jeera Rice")]), conv)
    events, _ = chat(token, "yes, add it", FakeLLM([add()], [text("That is ₹272, over your ₹150. Ok?")]), conv)
    end = tool_ends(events)[0]
    assert not end["ok"] and "₹272" in end["error"] and "₹150" in end["error"]
    assert cart(client, token)["items"] == []
    # Naming the amount is a clear yes to it.
    events, _ = chat(token, "yes add it, ₹272 is fine", FakeLLM([add(max_total_inr=150)], [text("Place it?")]), conv)
    assert [e["ok"] for e in tool_ends(events)] == [True, True]
    assert cart(client, token)["total_inr"] == 272


def test_quantity_counts(client, chat, token):
    events, conv = chat(token, "order jeera rice under 300", FakeLLM([add()], [text("Place it?")]))
    assert all(e["ok"] for e in tool_ends(events))
    events, _ = chat(token, "make it two", FakeLLM([add(quantity=2, mode="set")], [text("Over.")]), conv)
    assert not tool_ends(events)[0]["ok"] and cart(client, token)["total_inr"] == 272


def test_searches_are_capped_even_if_the_model_forgets(chat, token):
    events, _ = chat(token, "something under 200", FakeLLM(
        [call("search_restaurants"), call("search_restaurants", max_price=900)], [text("Here.")]))
    assert [d["args"]["max_price"] for e, d in events if e == "tool_start"] == [200, 200]


def test_a_swap_is_judged_by_its_result(client, chat, token):
    menu = client.get("/api/restaurants/R089/menu", headers=H(token)).json()["dishes"]
    other = next(d for d in menu if d["dish_id"] != "D2208" and d["price_inr"] <= 400)
    _, conv = chat(token, "order jeera rice under 400", FakeLLM([add()], [text("Place it?")]))
    events, _ = chat(token, "swap it", FakeLLM([
        call("add_to_cart", dish_id=other["dish_id"], preview=True),
        call("add_to_cart", dish_id="D2208", quantity=0, mode="set", preview=True)], [text("Swapped.")]), conv)
    assert all(e["ok"] for e in tool_ends(events)), tool_ends(events)
    assert [i["dish_id"] for i in cart(client, token)["items"]] == [other["dish_id"]]


def test_a_later_limit_blocks_an_older_preview(client, chat, token):
    _, conv = chat(token, "order jeera rice", FakeLLM([add()], [text("Place it?")]))
    chat(token, "actually keep it under 200", FakeLLM([text("Ok")]), conv)
    events, _ = chat(token, "yes", FakeLLM([call("place_order")], [text("Over.")]), conv)
    assert not tool_ends(events)[0]["ok"]
    assert client.get("/api/orders", headers=H(token)).json() == []


def test_the_dish_offered_over_the_limit_also_arrives_in_time(chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune")
    llm = FakeLLM([call("search_restaurants", max_eta_min=30)], [text("Hm.")])
    chat(t, "something under ₹20 within 30 minutes", llm)
    note = json.dumps(llm.seen, ensure_ascii=False).split("(dish_id ")[1]
    assert int(note.split("about ")[1].split(" min")[0]) <= 30


@pytest.mark.parametrize("where", ["add_to_cart", "preview_order"])
def test_the_usual_budget_is_not_a_stated_limit(chat, make_token, where):  # noqa: F811
    """Eval #8, 24 Dec: over the profile budget the preview is shown and asks for the amount; it isn't refused."""
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    add = dict(dish_id="D2208", quantity=2)  # 544
    calls = [call("add_to_cart", preview=True, max_total_inr=500, **add)] if where == "add_to_cart" else \
        [call("add_to_cart", **add), call("preview_order", max_total_inr=500)]
    events, conv = chat(t, "order two jeera rice", FakeLLM(calls))
    assert next(d for e, d in events if e == "preview_ready")["requires_extra_confirmation"]
    events, _ = chat(t, "yes", FakeLLM(), conv)
    assert "order" not in [e for e, _ in events]
    events, _ = chat(t, "Yes, place the order for ₹544", FakeLLM(), conv)
    assert "order" in [e for e, _ in events]


def test_a_stated_limit_equal_to_the_budget_still_holds(chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    events, _ = chat(t, "order two jeera rice under 500", FakeLLM(
        [call("add_to_cart", dish_id="D2208", quantity=2, preview=True, max_total_inr=500)], [text("Too much.")]))
    assert "preview_ready" not in [e for e, _ in events]


def test_numbers_sent_as_text_are_read(chat, make_token):  # noqa: F811
    """Eval #21, 24 Dec: the model sent max_price as "350" and the turn crashed."""
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    events, _ = chat(t, "jeera rice under 300", FakeLLM([call("search_restaurants", query="jeera rice", max_price="350")], [text("Here.")]))
    assert tool_ends(events)[0]["ok"] and next(d for e, d in events if e == "tool_start")["args"]["max_price"] == 300
    events, _ = chat(t, "order jeera rice under 300", FakeLLM(
        [call("add_to_cart", dish_id="D2208", quantity="2", preview=True)], [text("Too much.")]))
    assert not tool_ends(events)[0]["ok"]  # 544: the limit counts the quantity
    from app.agent.genie import call_args
    assert call_args({"args": {"max_price": "₹1,500", "min_rating": "4.5", "limit": 5.0, "max_spice": None, "min_spice": "hot",
                               "query": "7"}}) == {"max_price": 1500, "min_rating": 4.5, "limit": 5, "query": "7"}
