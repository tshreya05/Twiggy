"""After several rounds of suggestions, "the first one you mentioned" could be two dishes: Genie asks instead of adding one."""

import pytest

from app.agent.confirm import means_an_earlier_one
from tests.test_day5_genie import FakeLLM, call, chat, names, text, tool_ends  # noqa: F401

ADD = dict(dish_id="D2208", mode="set", preview=True)  # Jeera Rice


def suggest(q):
    return FakeLLM([call("search_restaurants", query=q)], [text(f"How about {q}?")])


@pytest.fixture
def token(make_token):
    return make_token(diet="veg", allergens=[], city="Pune", budget=1000)


def test_asks_once_after_two_rounds_then_adds(chat, token):  # noqa: F811
    _, conv = chat(token, "jeera rice", suggest("jeera rice"))
    chat(token, "anything else?", suggest("paneer"), conv)
    llm = FakeLLM([call("add_to_cart", **ADD)], [text("Which one?")])
    events, _ = chat(token, "ok add the first one you mentioned", llm, conv)
    assert not tool_ends(events)[0]["ok"] and "cart" not in names(events) and "Name both" in str(llm.seen[1])
    events, _ = chat(token, "add the first one you mentioned, jeera rice", FakeLLM([call("add_to_cart", **ADD)], [text("Added.")]), conv)
    assert tool_ends(events)[0]["ok"] and "preview_ready" in names(events)


def test_one_round_or_a_plain_first_one_is_clear(chat, token):  # noqa: F811
    _, conv = chat(token, "jeera rice", suggest("jeera rice"))
    events, _ = chat(token, "add the first one you mentioned", FakeLLM([call("add_to_cart", **ADD)], [text("Added.")]), conv)
    assert tool_ends(events)[0]["ok"]
    _, conv = chat(token, "paneer", suggest("paneer"))
    chat(token, "jeera rice", suggest("jeera rice"), conv)
    events, _ = chat(token, "add the first one", FakeLLM([call("add_to_cart", **ADD)], [text("Added.")]), conv)
    assert tool_ends(events)[0]["ok"]


def test_reading_an_earlier_one():
    for m in ("add the first one you mentioned", "the earlier one", "pehla wala jo bataya tha"):
        assert means_an_earlier_one(m), m
    for m in ("add the first one", "the second one you mentioned", "haan pehla wala add kar do", "yes"):
        assert not means_an_earlier_one(m), m


def test_genie_knows_the_citys_cuisines(chat, token):  # noqa: F811
    llm = FakeLLM([text("Hi!")])
    chat(token, "hi", llm)
    assert "Street Food" in llm.system and "Biryani" not in llm.system.split("City: ")[1].split(")")[0]
