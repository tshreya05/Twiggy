"""Fewer trips to the model: searches carry the best dishes, adding can preview, and a search that finds
nothing brings the closest options. The safety rules must hold exactly as before."""

import json

from app.agent import find
from app.db.models import User
from app.db.session import session_scope
from app.services import catalog
from app.services.auth import verify_token
from tests.test_day5_genie import FakeLLM, all_text_sent, call, chat, names, text, tool_ends  # noqa: F401


def reply(llm, n=-1):
    """The function results the model was sent before its nth call."""
    return [p["functionResponse"]["response"] for p in llm.seen[n][-1]["parts"]]


def test_an_order_takes_three_model_calls_and_still_needs_a_yes(client, chat, make_token):
    t = make_token(diet="veg", allergens=["peanut"], city="Pune", budget=500)
    llm = FakeLLM([call("search_restaurants", max_price=300, min_spice=3, open_now_only=True)],
                  [call("add_to_cart", dish_id="D2208", preview=True, max_total_inr=300),
                   ],
                  [text("Jeera Rice, ₹272. Shall I place it?")])
    events, conv = chat(t, "something spicy under 300", llm)
    n = names(events)
    assert n.count("preview_ready") == 1 and n.count("dishes") == 1 and "order" not in n
    assert n.index("dishes") < n.index("preview_ready")
    starts = [d for e, d in events if e == "tool_start"]
    assert [s["name"] for s in starts] == ["search_restaurants", "add_to_cart", "preview_order"]
    assert "preview" not in starts[1]["args"] and starts[2]["args"] == {"max_total_inr": 300}
    assert reply(llm)[0]["preview"]["total_inr"] == 272
    events, _ = chat(t, "yes", FakeLLM([call("place_order")], [text("Done.")]), conv)
    assert next(d for e, d in events if e == "order")["total_inr"] == 272


def test_place_in_the_same_step_as_an_add_with_preview_is_refused(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    llm = FakeLLM([call("add_to_cart", dish_id="D2208", preview=True)], [call("place_order")], [text("Shall I?")])
    events, _ = chat(t, "yes yes order it", llm)
    assert "order" not in names(events) and "GATE" in tool_ends(events)[-1]["error"]


def test_no_preview_when_an_add_is_refused_or_the_limit_is_passed(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    llm = FakeLLM([call("add_to_cart", dish_id="D2208", preview=True, max_total_inr=100)], [text("Too much.")])
    events, _ = chat(t, "under 100", llm)
    assert "preview_ready" not in names(events) and "error" in reply(llm)[0]["preview"]
    llm = FakeLLM([call("add_to_cart", dish_id="D2208", mode="set", preview=True),
                   call("add_to_cart", dish_id="D9999", preview=True)], [text("One is missing.")])
    events, _ = chat(t, "both", llm)
    assert "preview_ready" not in names(events) and len(tool_ends(events)) == 2


def test_nothing_found_brings_closest_options_and_says_so(client, chat, make_token):
    t = make_token(diet="nonveg", allergens=["egg"], city="Chennai", budget=500)
    llm = FakeLLM([call("search_restaurants", query="egg fried rice")], [text("No egg fried rice.")])
    events, _ = chat(t, "egg fried rice please", llm)
    res = reply(llm)[0]["result"]
    assert res["count"] == 0 and "egg fried rice" in res["note"] and res["closest"]
    top = res["closest"][0]["best_dishes"][0]["name"].lower()
    assert "fried" in top or "rice" in top
    assert "restaurants" not in names(events)  # cards only for real matches


def test_extras_never_offer_an_unsafe_closed_or_filtered_out_dish(client, make_token):
    for diet, allergens, city in [("jain", ["gluten"], "Delhi"), ("veg", ["soy", "dairy"], "Mumbai"),
                                  ("nonveg", ["egg", "shellfish"], "Chennai")]:
        with session_scope() as db:
            user = db.get(User, verify_token(make_token(diet=diet, allergens=allergens, city=city, budget=500)))
            for args in ({"query": "prawn egg paneer cashew"}, {"cuisine": "chinese", "max_price": 200},
                         {"max_price": 250, "min_spice": 2}, {"query": "zzz"}):
                res = catalog.search_restaurants(db, user, **args, limit=8).model_dump()
                ex = find.extras(db, user, args, res)
                for rid, dishes in ex["dishes"].items():
                    ok = {d.dish_id for d in catalog.get_menu(db, user, rid).dishes}
                    assert catalog.get_menu(db, user, rid).is_open
                    for d in dishes:
                        assert d.dish_id in ok and d.safe_for_user
                        assert d.price_inr <= args.get("max_price", 10**6) and d.spice_level >= args.get("min_spice", 0)


def test_closed_restaurant_brings_open_alternatives_without_descriptions(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Bengaluru")
    llm = FakeLLM([call("search_restaurants", query="Spice Junction 13")], [text("It's closed.")])
    chat(t, "order something from Spice Junction 13", llm)
    res = reply(llm)[0]["result"]
    assert "closed" in res["note"] and all(r["is_open"] for r in res["closest"])
    assert "best_dishes" not in res["restaurants"][0]
    assert "description" not in json.dumps(res) and "every other restaurant" not in all_text_sent(llm).lower()


def test_the_mcp_tools_themselves_are_unchanged(client):
    import asyncio
    from app.mcp.server import mcp
    add = next(t for t in asyncio.run(mcp.list_tools()) if t.name == "add_to_cart")
    assert set(add.input_schema["properties"]) == {"dish_id", "quantity", "mode", "clear_cart_first"}


def test_searching_for_your_own_diet_counts_as_a_match(client, chat, make_token):
    llm = FakeLLM([call("search_restaurants", query="jain")], [text("Here you go.")])
    chat(make_token(diet="jain", allergens=[], city="Mumbai"), "a jain lunch", llm)
    assert "treat them as matches" in reply(llm)[0]["result"]["note"]
    llm = FakeLLM([call("search_restaurants", query="jain")], [text("Hmm.")])  # not this user's diet: no such claim
    chat(make_token(diet="nonveg", allergens=[], city="Mumbai"), "jain food", llm)
    assert "not what was asked for" in reply(llm)[0]["result"]["note"]


def test_when_nothing_fits_the_price_the_note_gives_the_cheapest(client, chat, make_token):
    llm = FakeLLM([call("search_restaurants", query="dessert", max_price=20)], [text("Nothing under 20.")])
    chat(make_token(diet="veg", allergens=[], city="Mumbai"), "a dessert under 20", llm)
    res = reply(llm)[0]["result"]
    assert res["closest"] == [] and "cheapest dish they can order costs ₹" in res["note"]


def test_a_third_search_after_two_empty_ones_is_not_run(client, chat, make_token):
    miss = [call("search_restaurants", query="zzz")]
    llm = FakeLLM(miss, miss, miss, [text("Not available.")])
    events, _ = chat(make_token(city="Mumbai"), "zzz", llm)
    assert [d["ok"] for d in tool_ends(events)] == [True, True, False]
    hit = [call("search_restaurants")]  # searches that find something are not limited
    events, _ = chat(make_token(city="Mumbai"), "compare", FakeLLM(hit, hit, hit, [text("Here.")]))
    assert all(d["ok"] for d in tool_ends(events))
