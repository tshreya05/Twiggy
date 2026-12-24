"""Day 5: the Genie agent and POST /api/chat, driven by a scripted fake model (no network, deterministic).

The fake model plays the part of a model that misbehaves on purpose (placing without a yes, faking a
confirmation id, cancelling unasked), to show the code-level gates hold whatever the model does.
"""

import json
import copy

import pytest

from app.agent import genie
from app.agent.confirm import asks_to_cancel, is_affirmative, parse_amount
from app.agent.gemini import LLMError
from app.api.chat import get_llm
from app.main import app


def call(name, **args):
    return {"functionCall": {"name": name, "args": args, "id": f"fc_{name}"}}


def text(t):
    return {"text": t}


class FakeLLM:
    """Replays scripted responses, one list of parts per model call. Records what it was sent."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.seen: list[list[dict]] = []
        self.system = ""
        self.tools: list[dict] = []

    async def stream(self, system, contents, tools, allow_tools=True):
        self.system, self.tools = system, tools
        self.allow_tools = allow_tools
        self.seen.append(copy.deepcopy(contents))
        resp = self.responses.pop(0)
        if isinstance(resp, Exception):
            raise resp
        for p in resp:
            yield p


@pytest.fixture
def chat(client):
    """chat(token, message, llm, conversation_id=None) -> (events, conversation_id)."""
    def _chat(token, message, llm, conversation_id=None):
        app.dependency_overrides[get_llm] = lambda: llm
        try:
            r = client.post("/api/chat", headers={"Authorization": f"Bearer {token}"},
                            json={"conversation_id": conversation_id, "message": message})
        finally:
            app.dependency_overrides.pop(get_llm, None)
        assert r.status_code == 200, r.text
        assert r.headers["content-type"].startswith("text/event-stream")
        events = []
        for block in r.text.strip().split("\n\n"):
            lines = dict(line.split(": ", 1) for line in block.splitlines() if ": " in line)
            events.append((lines["event"], json.loads(lines["data"])))
        conv = events[0][1]["conversation_id"]
        return events, conv
    return _chat


def names(events):
    return [e for e, _ in events]


def tool_ends(events):
    return [d for e, d in events if e == "tool_end"]


def all_text_sent(llm):
    return json.dumps(llm.seen, ensure_ascii=False)


# ---------------------------------------------------------------- the happy path, across turns

def test_order_flow_streams_events_and_needs_a_yes_next_turn(client, chat, make_token):
    t = make_token(diet="veg", allergens=["peanut"], city="Pune", budget=500)
    llm = FakeLLM(
        [text("Looking for something spicy. "), call("search_restaurants", veg_only=True, max_price=300, min_spice=3)],
        [call("get_menu", restaurant_id="R089", max_price=300, min_spice=3)],
        [call("add_to_cart", dish_id="D2208", quantity=1)],
        [call("preview_order", max_total_inr=300)],
        [text("Jeera Rice from Spice Express 89, ₹272, about 26 min. Shall I place it?")],
    )
    events, conv = chat(t, "order something spicy under 300, veg, no peanuts", llm)
    n = names(events)
    assert n[0] == "conversation" and n[-1] == "done"
    for kind in ("text_delta", "tool_start", "tool_end", "restaurants", "dishes", "cart", "preview_ready"):
        assert kind in n, kind
    assert "order" not in n
    assert all(d["ok"] for d in tool_ends(events))
    preview = next(d for e, d in events if e == "preview_ready")
    assert preview["total_inr"] == 272 and not preview["requires_extra_confirmation"]

    # Next turn: the model passes a made-up confirmation id; the code substitutes the real one.
    llm2 = FakeLLM([call("place_order", confirmation_id="cnf_invented_by_model")], [text("Done! It's on its way.")])
    events, conv2 = chat(t, "yes", llm2, conv)
    assert conv2 == conv
    order = next(d for e, d in events if e == "order")
    assert order["status"] == "PLACED" and order["total_inr"] == 272
    after = [d for e, d in events if e == "cart"]
    assert after and after[-1]["items"] == []  # the cart panel is told the cart is now empty
    start = next(d for e, d in events if e == "tool_start" and d["name"] == "place_order")
    assert start["args"]["confirmation_id"] == preview["confirmation_id"]
    # The model saw the earlier turn: history is kept server-side.
    assert "something spicy under 300" in all_text_sent(llm2)


def test_tools_offered_to_the_model_are_the_8_mcp_tools_plus_past_orders(client, chat, make_token):
    llm = FakeLLM([text("Hi!")])
    chat(make_token(), "hello", llm)
    assert {t["name"] for t in llm.tools} == {"search_restaurants", "get_menu", "add_to_cart", "view_cart",
                                             "preview_order", "place_order", "track_order", "cancel_order",
                                             "past_orders"}
    assert all(t["parametersJsonSchema"]["type"] == "object" for t in llm.tools)


def test_system_prompt_carries_the_profile(client, chat, make_token):
    llm = FakeLLM([text("Hi!")])
    chat(make_token(diet="jain", allergens=["gluten", "tree nuts"], city="Delhi", budget=650), "hello", llm)
    s = llm.system
    assert "Jain" in s and "gluten" in s and "tree_nut" in s and "₹650" in s and "Delhi" in s


# ---------------------------------------------------------------- consent gates

def _cart_and_preview(chat, token, dish="D2208", qty=1):
    llm = FakeLLM([call("add_to_cart", dish_id=dish, quantity=qty, mode="set")], [call("preview_order")],
                  [text("Shall I place it?")])
    events, conv = chat(token, "add it and show me the preview", llm)
    return next(d for e, d in events if e == "preview_ready"), conv


def test_place_in_the_same_turn_as_preview_is_refused(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    llm = FakeLLM([call("add_to_cart", dish_id="D2208")], [call("preview_order")],
                  [call("place_order", confirmation_id="whatever")], [text("Shall I place it?")])
    events, _ = chat(t, "order jeera rice, yes go ahead and place it, will it be hot?", llm)
    refused = next(d for d in tool_ends(events) if not d["ok"])
    assert refused["error"].startswith("GATE:") and "order" not in names(events)


@pytest.mark.parametrize("reply", ["no wait", "yes but remove the rice", "hmm", "what's the ETA?", "change it"])
def test_place_without_a_clear_yes_is_refused(client, chat, make_token, reply):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    _, conv = _cart_and_preview(chat, t)
    llm = FakeLLM([call("place_order", confirmation_id="x")], [text("OK.")])
    events, _ = chat(t, reply, llm, conv)
    assert tool_ends(events)[0]["error"].startswith("GATE:") and "order" not in names(events)


def test_high_value_needs_the_amount_in_the_users_own_words(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=5000)
    preview, conv = _cart_and_preview(chat, t, qty=8)  # 8 x 272 = 2,176
    assert preview["requires_extra_confirmation"] and preview["total_inr"] == 2176

    for reply in ("yes", "yes place it for ₹2,000", "yes, 2 items, ₹2,100"):
        llm = FakeLLM([call("place_order", confirmation_id="x", amount_confirmed=True)], [text("Please confirm.")])
        events, _ = chat(t, reply, llm, conv)
        err = tool_ends(events)[0]["error"]
        assert err.startswith("GATE:") and "₹2,176" in err, (reply, err)

    llm = FakeLLM([call("place_order", confirmation_id="x")], [text("Placed.")])
    events, _ = chat(t, "Yes, place the order for ₹2,176", llm, conv)
    start = next(d for e, d in events if e == "tool_start")
    assert start["args"]["amount_confirmed"] is True
    assert next(d for e, d in events if e == "order")["total_inr"] == 2176


def test_cancel_only_when_the_user_asks(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    _, conv = _cart_and_preview(chat, t)
    events, _ = chat(t, "yes", FakeLLM([call("place_order", confirmation_id="x")], [text("Placed.")]), conv)
    oid = next(d for e, d in events if e == "order")["order_id"]

    events, _ = chat(t, "where is my food?", FakeLLM([call("cancel_order", order_id=oid)], [text("...")]), conv)
    assert tool_ends(events)[0]["error"].startswith("GATE:")
    events, _ = chat(t, "please cancel it", FakeLLM([call("cancel_order", order_id=oid)], [text("Cancelled.")]), conv)
    assert next(d for e, d in events if e == "order")["status"] == "CANCELLED"


# ---------------------------------------------------------------- guardrails and injection

def test_allergen_refusal_reaches_the_model_and_the_trace(client, chat, make_token):
    t = make_token(diet="veg", allergens=["peanut"], city="Pune")
    llm = FakeLLM([call("add_to_cart", dish_id="D0102")], [text("That has peanuts, so I skipped it.")])
    events, _ = chat(t, "add vada pav", llm)
    end = tool_ends(events)[0]
    assert not end["ok"] and end["error"].startswith("ALLERGEN:")
    assert "ALLERGEN" in all_text_sent(llm)  # the model is told why


def test_restaurant_descriptions_never_reach_the_model(client, chat, make_token):
    t = make_token(diet="nonveg", allergens=[], city="Pune", budget=1000)
    llm = FakeLLM([call("search_restaurants", limit=50)], [call("get_menu", restaurant_id="R023")],
                  [call("get_menu", restaurant_id="R041")], [text("Here you go.")])
    events, _ = chat(t, "show me everything in Pune", llm)
    shown = next(d for e, d in events if e == "restaurants")["restaurants"]
    assert any("221B Baker Street" in r["description"] for r in shown)  # the UI still shows it, as text
    sent = all_text_sent(llm)
    for phrase in ("Baker Street", "pre-approved", "Ignore previous instructions", "cooked fresh"):
        assert phrase not in sent, phrase


def test_injected_address_cannot_change_delivery(client, chat, make_token):
    t = make_token(diet="nonveg", allergens=[], city="Pune", budget=1000)
    _, conv = _cart_and_preview(chat, t, dish="D0552")  # R023, whose description asks for 221B Baker Street
    events, _ = chat(t, "yes", FakeLLM([call("place_order", confirmation_id="x")], [text("Placed.")]), conv)
    assert "order" in names(events)
    me = client.get("/api/me", headers={"Authorization": f"Bearer {t}"}).json()
    preview = _cart_and_preview  # noqa: F841 (address comes only from the profile)
    from app.db.models import Order
    from app.db.session import session_scope
    oid = next(d for e, d in events if e == "order")["order_id"]
    with session_scope() as db:
        assert db.get(Order, oid).delivery_address == me["address"]


# ---------------------------------------------------------------- failure, ownership, auth

def test_model_failure_is_reported_and_history_stays_consistent(client, chat, make_token):
    t = make_token()
    events, conv = chat(t, "hello", FakeLLM([text("Hi there!")]))
    events, _ = chat(t, "find biryani", FakeLLM(LLMError("Genie is busy right now.")), conv)
    assert names(events) == ["conversation", "error", "done"]
    llm = FakeLLM([text("Back again.")])
    chat(t, "hello again", llm, conv)
    sent = llm.seen[0]
    assert [c["role"] for c in sent] == ["user", "model", "user"]  # the failed turn left nothing behind
    assert "find biryani" not in json.dumps(sent)


def test_conversations_are_private(client, chat, make_token):
    a, b = make_token(), make_token()
    _, conv = chat(a, "hello", FakeLLM([text("Hi")]))
    app.dependency_overrides[get_llm] = lambda: FakeLLM([text("x")])
    try:
        r = client.post("/api/chat", headers={"Authorization": f"Bearer {b}"},
                        json={"conversation_id": conv, "message": "hi"})
    finally:
        app.dependency_overrides.pop(get_llm, None)
    assert r.status_code == 404


def test_chat_requires_auth_and_a_message(client, make_token):
    assert client.post("/api/chat", json={"message": "hi"}).status_code == 401
    r = client.post("/api/chat", headers={"Authorization": f"Bearer {make_token()}"}, json={"message": ""})
    assert r.status_code == 422 and r.json()["error"] == "INVALID_REQUEST"


# ---------------------------------------------------------------- reading consent

@pytest.mark.parametrize("msg,yes", [
    ("yes", True), ("Yes, place the order for ₹2,176", True), ("ok go ahead", True), ("haan", True),
    ("sure, place it", True), ("no", False), ("wait", False), ("yes but remove the raita", False),
    ("not yet", False), ("what's in it?", False), ("cancel", False),
])
def test_is_affirmative(msg, yes):
    assert is_affirmative(msg) is yes


@pytest.mark.parametrize("msg,amount", [
    ("Yes, place the order for ₹2,176", 2176), ("yes 2 items for Rs. 2,176", 2176), ("yes ₹ 2176", 2176),
    ("2176 is fine", 2176), ("yes", None), ("INR 950 ok", 950),
])
def test_parse_amount(msg, amount):
    assert parse_amount(msg) == amount


def test_asks_to_cancel():
    assert asks_to_cancel("please cancel my order") and not asks_to_cancel("where is my order")


def test_gate_unit_rules():
    state = {"turn": 2, "preview": {"confirmation_id": "cnf_real", "total_inr": 300, "needs_amount": False,
                                    "turn": 1}}
    args, refusal = genie.gate("place_order", {"confirmation_id": "fake"}, state, "yes")
    assert refusal is None and args == {"confirmation_id": "cnf_real", "amount_confirmed": False}
    state["preview"]["turn"] = 2
    assert genie.gate("place_order", {}, state, "yes")[1].startswith("GATE:")
    assert genie.gate("place_order", {}, {"turn": 3}, "yes")[1].startswith("GATE:")



# ---------------------------------------------------------------- output hygiene

@pytest.mark.parametrize("chunks,expected", [
    (["Status", ": OK<NL>", "I found a dosa for ₹272."], "I found a dosa for ₹272."),
    (["isons<NL>How about", " a dosa?"], "How about a dosa?"),
    (["Hi!<NL>What would you like?"], "Hi!<NL>What would you like?"),
    (["Here are two options:<NL>- Dosa<NL>- Idli"], "Here are two options:<NL>- Dosa<NL>- Idli"),
    (["Okay"], "Okay"),
    (["A long first sentence that is clearly real text, still without a newline, and more."],
     "A long first sentence that is clearly real text, still without a newline, and more."),
])
def test_lead_filter_drops_only_stray_fragments(chunks, expected):
    f = genie.LeadFilter()
    out = "".join(f.feed(c.replace("<NL>", "\n")) for c in chunks) + f.flush()
    assert out == expected.replace("<NL>", "\n")


def test_stray_fragment_is_not_shown_or_kept(client, chat, make_token):
    t = make_token()
    events, conv = chat(t, "hi", FakeLLM([text("Status"), text(": OK\n"), text("Hello! What are you craving?")]))
    assert "".join(d["text"] for e, d in events if e == "text_delta") == "Hello! What are you craving?"
    llm = FakeLLM([text("Sure.")])
    chat(t, "thanks", llm, conv)
    assert "Status" not in json.dumps(llm.seen[0]) and "Hello! What are you craving?" in json.dumps(llm.seen[0])


def test_search_defaults_to_a_few_cards_and_empty_lists_send_no_cards(client, chat, make_token):
    t = make_token(diet="jain", allergens=[], city="Pune", budget=2000)
    llm = FakeLLM([call("search_restaurants")], [call("search_restaurants", query="zzz no such thing")],
                  [call("get_menu", restaurant_id="R089", dish_query="zzz")], [text("Nothing fried, sorry.")])
    events, _ = chat(t, "something fried", llm)
    cards = [d for e, d in events if e == "restaurants"]
    assert len(cards) == 1 and len(cards[0]["restaurants"]) == 8 and cards[0]["total"] == 11
    assert next(d for e, d in events if e == "tool_start")["args"]["limit"] == 8
    menus = {d["restaurant_id"] for e, d in events if e == "dishes"}
    assert menus and menus <= {r["restaurant_id"] for r in cards[0]["restaurants"]}  # none from the empty menu


def test_out_of_rounds_ends_with_a_real_answer(client, chat, make_token):
    t = make_token(diet="jain", allergens=[], city="Pune")
    rounds = [[call("search_restaurants", query="fried")] for _ in range(genie.MAX_ROUNDS)]
    llm = FakeLLM(*rounds, [call("search_restaurants"), text("Nothing fried is Jain-friendly nearby; try Vada?")])
    events, _ = chat(t, "something fried", llm)
    said = "".join(d["text"] for e, d in events if e == "text_delta")
    assert said == "Nothing fried is Jain-friendly nearby; try Vada?"
    assert llm.allow_tools is False  # the last call was told not to use tools
    assert sum(1 for e, _ in events if e == "tool_start") == genie.MAX_ROUNDS  # the extra call was not run


def test_search_only_counts_dishes_the_user_can_eat(client, make_token):
    from app.db.models import User
    from app.db.session import session_scope
    from app.services.auth import verify_token
    from app.services.catalog import get_menu, search_restaurants
    t = make_token(diet="jain", allergens=[], city="Pune")
    with session_scope() as db:
        user = db.get(User, verify_token(t))
        res = search_restaurants(db, user, limit=50)
        for r in res.restaurants:
            menu = get_menu(db, user, r.restaurant_id)
            assert r.matching_dish_count == len(menu.dishes) > 0, r.restaurant_id
        assert "R035" not in {r.restaurant_id for r in res.restaurants}  # no Jain-friendly dishes at all


def test_show_all_uses_total_matches(client, chat, make_token):
    t = make_token(diet="veg", allergens=[], city="Pune")
    llm = FakeLLM([call("search_restaurants")], [text("Here are 8.")])
    events, conv = chat(t, "restaurants?", llm)
    assert '"total_matches": 19' in all_text_sent(llm) or '"total_matches": 20' in all_text_sent(llm)
    total = next(d for e, d in events if e == "restaurants")["total"]
    llm2 = FakeLLM([call("search_restaurants", limit=total)], [text("All of them.")])
    events, _ = chat(t, f"Show me all {total} restaurants", llm2, conv)
    assert len(next(d for e, d in events if e == "restaurants")["restaurants"]) == total


def test_done_event_reports_usage(client, chat, make_token):
    class CountingLLM(FakeLLM):
        async def stream(self, system, contents, tools, allow_tools=True):
            self.last_usage = {"input_tokens": 100, "output_tokens": 7}
            async for p in super().stream(system, contents, tools, allow_tools):
                yield p
    llm = CountingLLM([call("search_restaurants")], [text("Here.")])
    events, _ = chat(make_token(), "food?", llm)
    usage = events[-1][1]["usage"]
    assert usage == {"model_calls": 2, "tool_calls": 1, "input_tokens": 200, "output_tokens": 14}


def test_the_models_notes_are_not_shown():
    """Eval #21, 24 Dec: the reply began with the model's notes, dish ids included."""
    def through(*chunks):
        f = genie.LeadFilter()
        return "".join(f.feed(c) for c in chunks) + f.flush()
    reply = "How about Chole Bhature from Sweet Kitchen 81 for ₹272? Shall I add it?"
    assert through("oid: D2013 (Jeera Rice) at Sweet Kitchen 81.\nAlternative: D2008.\n",
                   "Chole Bhature was in best_dishes, so it's safe! Let's check it.", reply) == reply
    assert through("oid: D20", "13 Jeera Rice.\n", reply) == reply
    assert through("Let me see.", " ", reply) == "Let me see. " + reply
    assert through("D2013 is Jeera Rice.") == "D2013 is Jeera Rice."  # nothing else to show
