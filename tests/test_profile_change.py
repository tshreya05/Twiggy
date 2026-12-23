"""Changing the profile mid-chat: results found for the old city, diet, allergies or budget must not be reused.

Found live: after moving from Bengaluru (no biryani) to Chennai, Genie answered "no biryani" from memory."""

import pytest

from tests.test_day5_genie import FakeLLM, all_text_sent, call, chat, names, text, tool_ends  # noqa: F401


def change(client, token, **new):
    h = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/me", headers=h).json()
    r = client.put("/api/me", headers=h, json=me | new)
    assert r.status_code == 200, r.text


def ask_in_bengaluru(chat, make_token):
    t = make_token(diet="nonveg", allergens=["fish"], city="Bengaluru", budget=1000)
    llm = FakeLLM([call("search_restaurants", query="biryani")], [text("No biryani near you. Try Tadka Cafe 73?")])
    _, conv = chat(t, "find biryani", llm)
    return t, conv


def test_a_new_city_starts_from_a_clean_history(client, chat, make_token):
    t, conv = ask_in_bengaluru(chat, make_token)
    change(client, t, city="Chennai")
    llm = FakeLLM([call("search_restaurants", query="biryani")], [text("Desi House 12 has biryani.")])
    events, same = chat(t, "find biryani", llm, conv)
    assert same == conv
    assert [c["role"] for c in llm.seen[0]] == ["user"]  # only the new message
    found = tool_ends(events)[0]["result"]
    assert found["city"] == "Chennai" and found["count"] > 0
    # From the next message on, the new history is kept as usual.
    llm = FakeLLM([text("Yes, 25 dishes.")])
    chat(t, "do they have more?", llm, conv)
    assert len(llm.seen[0]) == 5


@pytest.mark.parametrize("new", [{"diet": "veg"}, {"allergens": ["fish", "egg"]}, {"default_budget_inr": 300}])
def test_diet_allergies_and_budget_count_too(client, chat, make_token, new):
    t, conv = ask_in_bengaluru(chat, make_token)
    change(client, t, **new)
    llm = FakeLLM([text("Let me look again.")])
    chat(t, "what else?", llm, conv)
    assert len(llm.seen[0]) == 1


def test_name_address_or_no_change_keeps_the_history(client, chat, make_token):
    t, conv = ask_in_bengaluru(chat, make_token)
    change(client, t, name="Asha", address="12 Main Road", allergens=["fish"])
    llm = FakeLLM([text("Sure.")])
    chat(t, "what else?", llm, conv)
    assert len(llm.seen[0]) == 5


def test_yes_after_a_profile_change_does_not_place_the_old_preview(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    llm = FakeLLM([call("add_to_cart", dish_id="D2208", preview=True)], [text("₹272. Shall I place it?")])
    events, conv = chat(t, "order one", llm)
    assert "preview_ready" in names(events)
    change(client, t, allergens=["dairy"])
    events, _ = chat(t, "yes", FakeLLM([call("place_order")], [text("Let me check again.")]), conv)
    assert "order" not in names(events) and "GATE" in tool_ends(events)[0]["error"]


def test_a_stated_limit_survives_a_profile_change(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    _, conv = chat(t, "something under 150", FakeLLM([text("Sure.")]))
    change(client, t, city="Chennai")
    events, _ = chat(t, "find dosa", FakeLLM([call("search_restaurants", query="dosa")], [text("Here.")]), conv)
    start = next(d for e, d in events if e == "tool_start")
    assert start["args"]["max_price"] == 150
