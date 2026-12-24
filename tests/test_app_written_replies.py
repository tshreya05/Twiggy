"""The app writes the cart and order replies itself, to spend fewer Gemini requests. No rule gets looser for it."""

import pytest

from app.agent.confirm import is_affirmative, is_only_yes, reply_language
from app.db.models import Order
from app.db.session import session_scope
from tests.test_day5_genie import FakeLLM, call, chat, names, text, tool_ends  # noqa: F401

ADD = dict(dish_id="D2208", mode="set", preview=True)  # Jeera Rice, ₹272


def said(events):
    return "".join(d["text"] for e, d in events if e == "text_delta")


def calls(events):
    return events[-1][1]["usage"]["model_calls"]


def orders():
    with session_scope() as db:
        return db.query(Order).count()


@pytest.fixture
def previewed(chat, make_token):  # noqa: F811
    def _go(message="order jeera rice", budget=1000, **args):
        t = make_token(diet="veg", allergens=[], city="Pune", budget=budget)
        events, conv = chat(t, message, FakeLLM([call("add_to_cart", **ADD | args)], [text("From the model.")]))
        return t, conv, events
    return _go


def test_adding_takes_one_request_and_a_yes_takes_none(chat, previewed):  # noqa: F811
    t, conv, events = previewed(quantity=2)
    assert calls(events) == 1 and "preview_ready" in names(events) and "order" not in names(events)
    assert "2 × Jeera Rice" in said(events) and "₹544" in said(events) and said(events).endswith("cash on delivery. Shall I place the order?")
    before = orders()
    events, _ = chat(t, "yes", FakeLLM(), conv)
    assert calls(events) == 0 and orders() == before + 1
    assert next(d for e, d in events if e == "order")["total_inr"] == 544 and "keep ₹544 ready in cash" in said(events)
    assert [d for e, d in events if e == "cart"][-1]["items"] == []
    llm = FakeLLM([text("Which one?")])  # a second yes has nothing left to place; the model sees what happened
    events, _ = chat(t, "yes", llm, conv)
    assert orders() == before + 1 and "is placed" in str(llm.seen[0])


def test_a_high_value_order_still_needs_its_exact_amount(chat, previewed):  # noqa: F811
    t, conv, events = previewed(quantity=8, budget=5000)
    ask = "Yes, place the order for ₹2,176"
    assert ask in said(events) and "Shall I" not in said(events)
    before = orders()
    events, _ = chat(t, "yes", FakeLLM(), conv)
    assert calls(events) == 0 and ask in said(events) and "order" not in names(events)
    events, _ = chat(t, "Yes, place the order for ₹2,000", FakeLLM([text("That isn't the total.")]), conv)
    assert calls(events) == 1 and orders() == before
    events, _ = chat(t, ask, FakeLLM(), conv)
    assert calls(events) == 0 and orders() == before + 1


def test_over_budget_and_the_ten_limit_are_said(previewed):
    _, _, events = previewed(quantity=10, budget=300)
    assert "over the usual budget of ₹300" in said(events) and "10 is the most of one dish" in said(events)


@pytest.mark.parametrize("message", ["order jeera rice, is it spicy?", "order jeera rice, tell me if it's good", "jeera rice order karo, kitna spicy hai",
                                     "जीरा राइस ऑर्डर कर दो"])
def test_questions_and_hindi_script_go_to_the_model(previewed, message):
    _, _, events = previewed(message)
    assert calls(events) == 2 and said(events) == "From the model."


def test_a_search_or_refusal_in_the_turn_goes_to_the_model(chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    events, _ = chat(t, "order rice", FakeLLM([call("search_restaurants", query="jeera rice")], [call("add_to_cart", **ADD)],
                                              [text("Not an exact match.")]))
    assert calls(events) == 3
    events, _ = chat(t, "add both", FakeLLM([call("add_to_cart", dish_id="D9999", preview=False), call("add_to_cart", **ADD)],
                                            [text("One is missing.")]))
    assert calls(events) == 2 and said(events) == "One is missing."


@pytest.mark.parametrize("message", ["yes but make it two", "yes, how long?", "yes add a coke", "no", "haan do", "haan aur ek", "haan mat karo", "haan rehne do", "yes 2", "yes to Delhi"])
def test_anything_but_a_bare_yes_goes_to_the_model(chat, previewed, message):  # noqa: F811
    t, conv, _ = previewed()
    before = orders()
    events, _ = chat(t, message, FakeLLM([text("Let me check.")]), conv)
    assert calls(events) == 1 and orders() == before


def test_a_later_ok_is_about_the_last_reply_not_the_old_preview(chat, previewed):  # noqa: F811
    t, conv, _ = previewed()
    before = orders()
    chat(t, "how spicy is it?", FakeLLM([text("Mild. Want something hotter?")]), conv)
    events, _ = chat(t, "ok", FakeLLM([text("Searching.")]), conv)
    assert calls(events) == 1 and orders() == before
    events, _ = chat(t, "Yes, place the order", FakeLLM(), conv)  # the button on the preview card
    assert calls(events) == 0 and orders() == before + 1


def test_a_cart_changed_elsewhere_is_not_placed(chat, previewed):  # noqa: F811
    t, conv, _ = previewed()
    before = orders()
    from app.db.models import Cart
    from app.services.auth import verify_token
    with session_scope() as db:
        db.query(Cart).filter_by(user_id=verify_token(t)).one().items[0].quantity = 2
    events, _ = chat(t, "yes", FakeLLM([text("Your cart changed.")]), conv)
    assert not tool_ends(events)[0]["ok"] and orders() == before and said(events) == "Your cart changed."


def test_an_order_for_someone_else_and_an_unchecked_allergy_are_said(client, chat, make_token):  # noqa: F811
    t = make_token(diet="veg", allergens=[], city="Pune", budget=1000)
    r = client.post("/api/people", headers={"Authorization": f"Bearer {t}"}, json={
        "name": "Mum", "city": "Pune", "address": "5 Beach Road", "diet": "veg", "allergens": [], "default_budget_inr": 700})
    assert r.status_code < 300, r.text
    events, conv = chat(t, "order jeera rice", FakeLLM([call("add_to_cart", **ADD)]))
    assert "In your cart for Mum:" in said(events)
    events, _ = chat(t, "yes", FakeLLM(), conv)
    assert "Your order for Mum from" in said(events)
    from app.agent.genie import preview_reply
    p = {"cart": {"items": [{"quantity": 1, "name": "Dal"}], "restaurant_name": "A", "budget_inr": 500}, "total_inr": 90, "eta_min": 20,
         "over_budget": False, "requires_extra_confirmation": False, "message": "Total ₹90. Warning: can't check for kiwi."}
    assert "Warning: can't check for kiwi." in preview_reply(p)


def test_reading_a_bare_yes_and_the_language():
    for m in ("yes", "Yes please!", "ok go ahead", "yep, place it", "Yes, place the order for ₹2,176"):
        assert is_only_yes(m), m
    for m in ("yes for Mum", "yes the first one", "place", "good", "ok 3"):
        assert not is_only_yes(m), m
    for m in ("haan", "haan ji", "theek hai", "haan kar do", "haan order kar do", "ok bhai"):
        assert is_only_yes(m), m
    for m in ("haan do kar do", "theek hai par mirchi kam", "haan ek aur", "order kar do"):
        assert not is_only_yes(m), m
    assert not is_affirmative("jeera rice order kar do")
    assert reply_language("yes", ["order dal for ₹200"]) == "en"
    assert reply_language("dal order kar do", []) == reply_language("yes", ["mujhe dal chahiye"]) == "hinglish"
    assert reply_language("add a raita", ["mujhe dal chahiye"]) is None
    assert reply_language("हाँ", []) is None and reply_language("yes", ["ஆம்"]) is None


def test_a_hinglish_order_gets_hinglish_replies_without_the_model(chat, previewed):  # noqa: F811
    t, conv, events = previewed("jeera rice order kar do")
    assert calls(events) == 1 and "₹272" in said(events) and said(events).endswith("cash on delivery hai. Order place kar doon?")
    before = orders()
    events, _ = chat(t, "haan kar do", FakeLLM(), conv)
    assert calls(events) == 0 and orders() == before + 1 and "₹272 cash ready" in said(events)


def test_a_high_value_hinglish_order_still_needs_its_exact_amount(chat, previewed):  # noqa: F811
    t, conv, events = previewed("jeera rice order kar do", budget=5000, quantity=8)
    ask = "Yes, place the order for ₹2,176"
    before = orders()
    assert ask in said(events)
    events, _ = chat(t, "haan", FakeLLM(), conv)
    assert calls(events) == 0 and ask in said(events) and "confirm karna hoga" in said(events) and orders() == before
    events, _ = chat(t, ask, FakeLLM(), conv)
    assert calls(events) == 0 and orders() == before + 1 and "place ho gaya" in said(events)
