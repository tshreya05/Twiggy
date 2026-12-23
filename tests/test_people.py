"""Ordering for someone else: their own address, diet, allergies, budget, usual and chat history."""

import pytest

from tests.test_day5_genie import FakeLLM, call, chat, names, text, tool_ends  # noqa: F401

MUM = {"name": "Mum", "city": "Chennai", "address": "5 Beach Road", "diet": "veg", "allergens": ["dairy"],
       "default_budget_inr": 700}


@pytest.fixture
def api(client, make_token):
    """Calls as one signed-in user in Pune, who eats anything."""
    token = make_token(diet="nonveg", allergens=["peanut"], city="Pune", budget=500)

    def _api(method, path, json=None, ok=True):
        r = client.request(method, path, json=json, headers={"Authorization": f"Bearer {token}"})
        assert not ok or r.status_code < 300, r.text
        return r
    _api.token = token
    return _api


def add_dish(api, query=""):
    """Any dish the person being ordered for can have, straight into the cart."""
    for r in api("GET", f"/api/restaurants?query={query}").json()["restaurants"]:
        if r["is_open"]:
            for d in api("GET", f"/api/restaurants/{r['restaurant_id']}/menu?dish_query={query}").json()["dishes"]:
                api("POST", "/api/cart/items", {"dish_id": d["dish_id"], "quantity": 1, "mode": "set"})
                return d["dish_id"]
    raise AssertionError("nothing to order")


def preview(api):
    return api("POST", "/api/orders/preview").json()


def place(api, p, ok=True):
    return api("POST", "/api/orders", {"confirmation_id": p["confirmation_id"],
                                       "confirmed_total_inr": p["total_inr"]}, ok)


def test_an_account_starts_as_just_me(api):
    assert api("GET", "/api/people").json() == [{"person_id": "me", "name": "Me", "city": "Pune", "is_active": True}]
    me = api("GET", "/api/me").json()
    assert me["person_id"] == "me" and me["ordering_for"] is None


def test_adding_someone_switches_to_their_details_and_back(api):
    before = api("GET", "/api/me").json()
    new = api("POST", "/api/people", MUM).json()
    assert (new["ordering_for"], new["city"], new["address"], new["diet"], new["allergens"],
            new["default_budget_inr"]) == ("Mum", "Chennai", "5 Beach Road", "veg", ["dairy"], 700)
    assert [(p["name"], p["is_active"]) for p in api("GET", "/api/people").json()] == [("Me", False), ("Mum", True)]
    found = api("GET", "/api/restaurants").json()["restaurants"]
    assert {r["city"] for r in found} == {"Chennai"}
    menu = api("GET", f"/api/restaurants/{found[0]['restaurant_id']}/menu").json()["dishes"]
    assert all(d["veg"] and "dairy" not in d["allergens"] for d in menu)
    assert api("POST", "/api/people/me/select").json() == before
    assert api("POST", f"/api/people/{new['person_id']}/select").json() == new


def test_edits_go_to_the_person_being_ordered_for_only(api):
    before = api("GET", "/api/me").json()
    mum = api("POST", "/api/people", MUM).json()
    api("PUT", "/api/me", mum | {"allergens": ["dairy", "egg"]})
    assert api("POST", "/api/people/me/select").json() == before
    assert api("POST", f"/api/people/{mum['person_id']}/select").json()["allergens"] == ["dairy", "egg"]


def test_saving_a_form_opened_for_someone_else_is_refused(api):
    mine = api("GET", "/api/me").json()
    mum = api("POST", "/api/people", MUM).json()
    r = api("PUT", "/api/me", mine, ok=False)  # another tab still shows my profile
    assert r.status_code == 409 and r.json()["error"] == "PROFILE_SWITCHED"
    assert api("GET", "/api/me").json() == mum


@pytest.mark.parametrize("missing", ["name", "city", "address", "diet", "allergens", "default_budget_inr"])
def test_nothing_is_assumed_about_someone_else(api, missing):
    r = api("POST", "/api/people", {k: v for k, v in MUM.items() if k != missing}, ok=False)
    assert r.status_code == 422 and missing in r.json()["message"]
    assert len(api("GET", "/api/people").json()) == 1


@pytest.mark.parametrize("bad, code", [({"name": " "}, "INVALID_NAME"), ({"name": "me"}, "INVALID_NAME"),
                                       ({"address": "  "}, "INVALID_ADDRESS"), ({"city": "Atlantis"}, "UNKNOWN_CITY")])
def test_bad_details_are_refused(api, bad, code):
    r = api("POST", "/api/people", MUM | bad, ok=False)
    assert r.status_code == 422 and r.json()["error"] == code


def test_names_are_unique_and_the_list_is_capped(api):
    api("POST", "/api/people", MUM)
    assert api("POST", "/api/people", MUM | {"name": "mum"}, ok=False).json()["error"] == "NAME_TAKEN"
    for i in range(9):
        api("POST", "/api/people", MUM | {"name": f"Friend {i}"})
    assert api("POST", "/api/people", MUM | {"name": "One more"}, ok=False).json()["error"] == "TOO_MANY_PEOPLE"


def test_switching_empties_the_cart_but_choosing_the_same_person_does_not(api):
    mum = api("POST", "/api/people", MUM).json()
    add_dish(api)
    api("POST", f"/api/people/{mum['person_id']}/select")
    assert api("GET", "/api/cart").json()["items"]
    api("POST", "/api/people/me/select")
    assert api("GET", "/api/cart").json()["items"] == []


def test_a_preview_for_one_person_cannot_order_for_another(api):
    """Same city, same dish: only the person differs."""
    twin = MUM | {"city": "Pune", "address": "Pune (city centre)", "diet": "nonveg", "allergens": ["peanut"],
                  "default_budget_inr": 500}
    dish = add_dish(api)
    old = preview(api)
    api("POST", "/api/people", twin)
    api("POST", "/api/cart/items", {"dish_id": dish, "quantity": 1, "mode": "set"})
    r = place(api, old, ok=False)
    assert r.status_code == 409 and r.json()["error"] == "CART_CHANGED"
    assert place(api, preview(api)).json()["order"]["ordered_for"] == "Mum"


def test_a_new_address_needs_a_new_preview(api):
    add_dish(api)
    old = preview(api)
    api("PUT", "/api/me", api("GET", "/api/me").json() | {"address": "12 New Street"})
    assert place(api, old, ok=False).json()["error"] == "CART_CHANGED"
    assert place(api, preview(api)).json()["order"]["delivery_address"] == "12 New Street"


def test_orders_keep_who_and_where_after_switching_and_removing(api):
    add_dish(api)
    mine = place(api, preview(api)).json()["order"]
    mum = api("POST", "/api/people", MUM).json()
    add_dish(api)
    p = preview(api)
    assert (p["ordering_for"], p["delivery_address"]) == ("Mum", "5 Beach Road")
    hers = place(api, p).json()["order"]
    assert api("DELETE", f"/api/people/{mum['person_id']}").json()["person_id"] == "me"
    assert [x["name"] for x in api("GET", "/api/people").json()] == ["Me"]
    seen = {o["order_id"]: (o["ordered_for"], o["delivery_address"]) for o in api("GET", "/api/orders").json()}
    assert seen == {mine["order_id"]: (None, "Pune (city centre)"), hers["order_id"]: ("Mum", "5 Beach Road")}
    assert api("GET", f"/api/orders/{hers['order_id']}").json()["ordered_for"] == "Mum"


def test_my_own_profile_cannot_be_removed(api):
    api("POST", "/api/people", MUM)
    assert api("DELETE", "/api/people/me", ok=False).json()["error"] == "CANNOT_REMOVE"


def test_people_are_private(client, make_token, api):
    mum = api("POST", "/api/people", MUM).json()
    h = {"Authorization": f"Bearer {make_token()}"}
    for method, path in (("POST", "/select"), ("DELETE", "")):
        assert client.request(method, f"/api/people/{mum['person_id']}{path}", headers=h).status_code == 404
    assert client.get("/api/people").status_code == 401


def past(api, chat):  # noqa: F811
    events, _ = chat(api.token, "the usual", FakeLLM([call("past_orders")], [text("Here.")]))
    return tool_ends(events)[0]["result"]


def test_each_person_has_their_own_usual(api, chat):  # noqa: F811
    mine = add_dish(api)
    place(api, preview(api))
    mum = api("POST", "/api/people", MUM).json()
    assert past(api, chat)["orders_counted"] == 0
    for _ in range(3):
        hers = add_dish(api)
        place(api, preview(api))
    assert [(d["dish_id"], d["times_ordered"]) for d in past(api, chat)["most_ordered"]] == [(hers, 3)]
    api("POST", "/api/people/me/select")
    assert [(d["dish_id"], d["can_order_now"]) for d in past(api, chat)["most_ordered"]] == [(mine, True)]
    api("POST", f"/api/people/{mum['person_id']}/select")
    assert past(api, chat)["orders_counted"] == 3


def test_genie_knows_who_it_is_for_and_forgets_the_other_person(api, chat):  # noqa: F811
    llm = FakeLLM([text("Hi.")])
    _, conv = chat(api.token, "find something", llm)
    assert "ordering for someone else" not in llm.system
    # Same city and rules, so only the person tells them apart.
    api("POST", "/api/people", MUM | {"city": "Pune", "diet": "nonveg", "allergens": ["peanut"],
                                      "default_budget_inr": 500})
    dish = add_dish(api)
    llm = FakeLLM([call("preview_order")], [text("For Mum. Shall I place it?")])
    events, _ = chat(api.token, "preview it", llm, conv)
    assert len(llm.seen[0]) == 1 and "ordering for someone else: Mum" in llm.system
    assert next(d for e, d in events if e == "preview_ready")["ordering_for"] == "Mum"
    events, _ = chat(api.token, "yes", FakeLLM([call("place_order")], [text("Done.")]), conv)
    order = next(d for e, d in events if e == "order")
    assert (order["ordered_for"], order["delivery_address"]) == ("Mum", "5 Beach Road")
    assert order["items"][0]["dish_id"] == dish


def test_mcp_tools_use_the_active_person_and_keep_their_output(client, api):
    from app.schemas.tools import OrderView, PreviewOrderOutput
    assert "ordered_for" not in OrderView.model_fields and "ordering_for" not in PreviewOrderOutput.model_fields
    api("POST", "/api/people", MUM)
    from app.agent import genie
    from app.services.auth import verify_token
    import anyio
    ok, found = anyio.run(genie.call_tool, verify_token(api.token), "search_restaurants", {})
    assert ok and found["city"] == "Chennai"
