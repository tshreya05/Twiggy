"""Every request to Gemini resends the instructions, the tool list and the history, so their size is what tokens go on."""

import json

import anyio

from app.agent import genie
from app.mcp.server import mcp
from tests.test_day5_genie import FakeLLM, call, chat, names, text  # noqa: F401


def size(x):
    return len(json.dumps(x, ensure_ascii=False))


def test_genie_offers_every_tool_and_argument_the_server_has():
    """A new MCP tool or argument has to be put in BRIEF on purpose, or left out on purpose."""
    async def both():
        return {t.name: t for t in await mcp.list_tools()}, {t["name"]: t for t in await genie.tool_declarations()}
    server, ours = anyio.run(both)
    assert set(ours) == set(server) | {"past_orders"}
    extra = {"add_to_cart": {"preview", "max_total_inr"}}
    by_code = {"place_order": {"confirmation_id", "amount_confirmed"}}
    for name, t in server.items():
        theirs = set(t.input_schema.get("properties", {}))
        assert set(ours[name]["parametersJsonSchema"]["properties"]) == (theirs | extra.get(name, set())) - by_code.get(name, set())


def test_the_fixed_part_of_a_request_stays_small(client, chat, make_token):  # noqa: F811
    llm = FakeLLM([text("Hi!")])
    chat(make_token(), "hello", llm)
    # Cutting these two once made Genie answer English in Hinglish and read its rules out to the user.
    assert "English to English" in llm.system and "Speak only\nto the user" in llm.system
    assert "cash on delivery only" in llm.system and 'never "one of these"' in llm.system
    assert len(llm.system) < 5000 and size(llm.tools) < 3200


def test_earlier_turns_are_resent_in_short_but_their_dishes_can_still_be_ordered(client, chat, make_token):  # noqa: F811
    t = make_token(diet="nonveg", allergens=[], city="Chennai", budget=1000)
    signed = call("search_restaurants", query="biryani") | {"thoughtSignature": "SIGNED"}
    llm = FakeLLM([signed], [text("Try Egg Biryani.") | {"thoughtSignature": "SIGNED"}])
    _, conv = chat(t, "find biryani", llm)
    full = llm.seen[1]
    dish_id = full[-1]["parts"][0]["functionResponse"]["response"]["result"]["restaurants"][0]["best_dishes"][0].split(" | ")[0]

    llm = FakeLLM([text("Quite spicy.")])
    chat(t, "how spicy is it?", llm, conv)
    assert llm.seen[0][:3] == full  # the turn just before is there in full, exactly as Gemini made it

    llm = FakeLLM([call("add_to_cart", dish_id=dish_id, preview=True)], [text("Shall I place it?")])
    events, _ = chat(t, "the first one please", llm, conv)
    sent = llm.seen[0]
    assert "SIGNED" not in json.dumps(sent)
    assert size(sent[2]) < size(full[2]) / 2 and dish_id in json.dumps(sent[2])
    assert [c["parts"][0]["text"] for c in sent if "text" in c["parts"][0]] == [
        "find biryani", "Try Egg Biryani.", "how spicy is it?", "Quite spicy.", "the first one please"]
    assert "preview_ready" in names(events)


def test_conversations_saved_in_the_old_format_still_load():
    old = {"result": {"restaurants": [{"restaurant_id": "R1", "name": "A", "best_dishes": [
        {"dish_id": "D1", "name": "Dal", "price_inr": 90, "eta_min": 20}]}, {"restaurant_id": "R2", "name": "B"}]}}
    menu = {"result": {"restaurant_name": "A", "dishes": [{"dish_id": "D1", "name": "Dal", "price_inr": 90}]}}
    for response in (old, menu):
        short = genie._old_result(response)
        assert short == {"earlier_result": {"A": ["D1 | Dal | ₹90"]}}
        assert genie._old_result(short) == short
    assert genie._old_result({"error": "GATE: no"}) == {"error": "GATE: no"}
