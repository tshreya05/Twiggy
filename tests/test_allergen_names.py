"""Allergies in people's own words, fish (which the dataset doesn't label), and allergies we have no data on."""

import pytest

from app.agent.genie import _profile
from app.db.models import User
from app.db.session import session_scope
from app.services.allergens import blocked_by, canonical_list, unchecked
from app.services.auth import verify_token
from tests.test_day3 import tool


@pytest.mark.parametrize("said, blocks", [
    ("cashew nuts", {"tree_nut"}),
    ("Peanut Oil", {"peanut"}),
    ("peanut butter", {"peanut"}),
    ("lactose intolerant", {"dairy"}),
    ("casein", {"dairy"}),
    ("soy sauce", {"soy"}),
    ("allergic to eggs", {"egg"}),
    ("milk and eggs", {"dairy", "egg"}),
    ("shell fish", {"shellfish"}),
    ("tree-nuts", {"tree_nut"}),
    ("nuts", {"peanut", "tree_nut"}),
    ("mixed nuts", {"peanut", "tree_nut"}),
    ("sea food", {"fish", "shellfish"}),
    ("seafood", {"fish", "shellfish"}),
    ("prawns", {"shellfish"}),
    ("fish", {"fish"}),
])
def test_own_words_block_the_right_allergens(said, blocks):
    assert blocked_by([said]) == blocks
    assert blocked_by(canonical_list([said])) == blocks  # and still do once stored on the profile
    assert unchecked([said]) == []


def _fish_dishes(client, token):
    ok, found = tool(client, token, "search_restaurants", query="fish fry", open_now_only=True, limit=50)
    assert ok, found
    return [d for r in found["restaurants"]
            for d in tool(client, token, "get_menu", restaurant_id=r["restaurant_id"], dish_query="fish fry")[1]["dishes"]]


@pytest.mark.parametrize("allergy", ["fish", "sea food"])
def test_fish_allergy_blocks_fish(client, make_token, allergy):
    dishes = _fish_dishes(client, make_token(diet="nonveg", allergens=[], city="Chennai"))
    assert dishes and all("fish" in d["allergens"] for d in dishes)
    t = make_token(diet="nonveg", allergens=[allergy], city="Chennai")
    assert _fish_dishes(client, t) == []
    ok, err = tool(client, t, "add_to_cart", dish_id=dishes[0]["dish_id"])
    assert not ok and "ALLERGEN" in err and "contains fish" in err


def test_shellfish_allergy_still_allows_fish(client, make_token):
    assert _fish_dishes(client, make_token(diet="nonveg", allergens=["shellfish"], city="Chennai"))


def test_allergy_without_data_is_never_silent(client, make_token):
    t = make_token(diet="veg", allergens=["sesame", "peanut"], city="Pune", budget=1000)
    ok, added = tool(client, t, "add_to_cart", dish_id="D2208")
    assert ok and "can't check for sesame" in added["message"] and "peanut" not in added["message"]
    ok, p = tool(client, t, "preview_order")
    assert ok and "can't check for sesame" in p["message"]
    with session_scope() as db:
        assert "can't check for sesame" in _profile(db, db.get(User, verify_token(t)))["allergies"]


def test_no_warning_when_every_allergy_is_checked(client, make_token):
    t = make_token(diet="veg", allergens=["peanut"], city="Pune", budget=1000)
    assert "can't check" not in tool(client, t, "add_to_cart", dish_id="D2208")[1]["message"]
    assert "can't check" not in tool(client, t, "preview_order")[1]["message"]
