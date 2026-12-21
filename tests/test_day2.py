"""Day 2: accounts, profile, cart (REST + MCP), search filters and ETA. All IDs are from data/twiggy_v1.

Pune fixtures used below:
  R089 Spice Express 89 (open): D2208 Jeera Rice ₹272 veg, D2205 Jeera Rice ₹341 veg, D2201 Rogan Josh nonveg
  R005 Tadka Junction 5 (open): D0102 Vada Pav ₹171 veg, contains peanut + gluten
  R011 (open):                  D0252 Egg Fried Rice ₹228, veg_type egg
  R065 Desi Darbar 65 (closed): D1601 Butter Chicken
  R001 is in Bengaluru:         D0001 Mysore Masala Dosa
"""

import uuid

import pytest

from app.services import geo
from tests.test_day1_contract import mcp_call


def H(token):
    return {"Authorization": f"Bearer {token}"}


def email():
    return f"user-{uuid.uuid4().hex[:10]}@example.test"


def add(client, token, dish_id, quantity=1, mode="increment", **kw):
    return client.post("/api/cart/items", headers=H(token), json={"dish_id": dish_id, "quantity": quantity,
                                                                  "mode": mode, **kw})


# ---------------------------------------------------------------- accounts

def test_signup_login_and_me(client):
    e = email()
    r = client.post("/api/auth/signup", json={"email": e, "password": "longenough1", "name": "Asha"})
    assert r.status_code == 200, r.text
    me = client.get("/api/me", headers=H(r.json()["token"])).json()
    assert me["email"] == e and me["name"] == "Asha" and me["diet"] in ("veg", "jain", "eggetarian", "nonveg")

    r = client.post("/api/auth/login", json={"email": e.upper(), "password": "longenough1"})
    assert r.status_code == 200 and r.json()["token"]


def test_login_wrong_password_and_unknown_email_look_the_same(client):
    e = email()
    client.post("/api/auth/signup", json={"email": e, "password": "longenough1", "name": "A"})
    a = client.post("/api/auth/login", json={"email": e, "password": "wrong-password"})
    b = client.post("/api/auth/login", json={"email": email(), "password": "wrong-password"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json() and a.json()["error"] == "INVALID_CREDENTIALS"


@pytest.mark.parametrize("body,status,code", [
    ({"password": "short", "name": "A"}, 422, "WEAK_PASSWORD"),
    ({"password": "longenough1", "name": "  "}, 422, "INVALID_NAME"),
])
def test_signup_rejects_bad_input(client, body, status, code):
    r = client.post("/api/auth/signup", json={"email": email(), **body})
    assert r.status_code == status and r.json()["error"] == code


def test_duplicate_email_is_409(client):
    e = email()
    assert client.post("/api/auth/signup", json={"email": e, "password": "longenough1", "name": "A"}).status_code == 200
    r = client.post("/api/auth/signup", json={"email": e.upper(), "password": "longenough1", "name": "B"})
    assert r.status_code == 409 and r.json()["error"] == "EMAIL_TAKEN"


def test_me_requires_token(client):
    assert client.get("/api/me").status_code == 401
    r = client.get("/api/me", headers=H("not-a-token"))
    assert r.status_code == 401 and r.json()["error"] == "UNAUTHENTICATED"


def test_put_me_updates_profile_and_canonicalises(client, make_token):
    token = make_token(diet="veg", allergens=[], city="Pune", budget=500)
    body = {"name": "Ravi", "city": "bangalore", "address": "MG Road", "diet": "jain",
            "allergens": ["Peanuts", "tree nuts", "milk"], "default_budget_inr": 800}
    r = client.put("/api/me", headers=H(token), json=body)
    assert r.status_code == 200, r.text
    p = r.json()
    assert (p["city"], p["diet"], p["default_budget_inr"]) == ("Bengaluru", "jain", 800)
    assert p["allergens"] == ["dairy", "peanut", "tree_nut"]


def test_put_me_rejects_unknown_city_and_bad_budget(client, make_token):
    token = make_token()
    base = {"city": "Pune", "diet": "veg", "allergens": [], "default_budget_inr": 500}
    r = client.put("/api/me", headers=H(token), json={**base, "city": "Atlantis"})
    assert r.status_code == 422 and r.json()["error"] == "UNKNOWN_CITY"
    r = client.put("/api/me", headers=H(token), json={**base, "default_budget_inr": 0})
    assert r.status_code == 422 and r.json()["error"] == "INVALID_REQUEST"


def test_changing_city_clears_the_cart(client, make_token):
    token = make_token(diet="veg", allergens=[], city="Pune")
    assert add(client, token, "D2208").status_code == 200
    client.put("/api/me", headers=H(token), json={"city": "Mumbai", "diet": "veg", "allergens": [],
                                                  "default_budget_inr": 500})
    assert client.get("/api/cart", headers=H(token)).json()["items"] == []


# ---------------------------------------------------------------- cart

def test_add_view_increment_and_remove(client, make_token):
    token = make_token(diet="veg", allergens=["peanut"], city="Pune", budget=500)
    r = add(client, token, "D2208")
    assert r.status_code == 200, r.text
    cart = r.json()["cart"]
    assert cart["restaurant_id"] == "R089" and cart["total_inr"] == 272 and cart["valid"]
    assert cart["items"] == [{"dish_id": "D2208", "name": "Jeera Rice", "quantity": 1, "unit_price_inr": 272,
                              "line_total_inr": 272}]
    assert cart["eta_min"] >= 1

    r = add(client, token, "D2208")  # increment -> 2, ₹544 > ₹500 budget: allowed but flagged
    cart = r.json()["cart"]
    assert cart["total_inr"] == 544 and not cart["valid"]
    assert [v["kind"] for v in cart["violations"]] == ["budget"]
    assert "budget" in r.json()["message"]

    r = add(client, token, "D2208", 0, "set")
    assert r.status_code == 200 and r.json()["cart"]["items"] == [] and r.json()["cart"]["restaurant_id"] is None
    r = add(client, token, "D2208", 0, "set")
    assert r.status_code == 404 and r.json()["error"] == "NOT_IN_CART"


def test_allergen_dish_rejected_and_cart_unchanged(client, make_token):
    token = make_token(diet="veg", allergens=["peanut"], city="Pune")
    add(client, token, "D2208")
    before = client.get("/api/cart", headers=H(token)).json()
    r = add(client, token, "D0102", clear_cart_first=True)
    assert r.status_code == 422 and r.json()["error"] == "ALLERGEN" and "peanut" in r.json()["message"]
    assert client.get("/api/cart", headers=H(token)).json() == before


def test_nuts_allergy_blocks_peanut_dish(client, make_token):
    token = make_token(diet="veg", allergens=["nuts"], city="Pune")
    r = add(client, token, "D0102")
    assert r.status_code == 422 and r.json()["error"] == "ALLERGEN"


@pytest.mark.parametrize("diet,dish,ok", [
    ("veg", "D2201", False), ("veg", "D0252", False), ("eggetarian", "D0252", True),
    ("eggetarian", "D2201", False), ("jain", "D2205", True), ("jain", "D0252", False), ("nonveg", "D2201", True),
])
def test_diet_enforced_on_add(client, make_token, diet, dish, ok):
    token = make_token(diet=diet, allergens=[], city="Pune", budget=1000)
    r = add(client, token, dish)
    if ok:
        assert r.status_code == 200, r.text
    else:
        assert r.status_code == 422 and r.json()["error"] == "DIET"


def test_closed_restaurant_rejected(client, make_token):
    token = make_token(diet="nonveg", allergens=[], city="Pune")
    r = add(client, token, "D1601")
    assert r.status_code == 422 and r.json()["error"] == "CLOSED_RESTAURANT"


def test_other_city_rejected(client, make_token):
    token = make_token(diet="veg", allergens=[], city="Pune")
    r = add(client, token, "D0001")
    assert r.status_code == 422 and r.json()["error"] == "WRONG_CITY"


def test_one_restaurant_per_cart(client, make_token):
    token = make_token(diet="nonveg", allergens=[], city="Pune", budget=1000)
    add(client, token, "D2208")
    r = add(client, token, "D0102")
    assert r.status_code == 409 and r.json()["error"] == "DIFFERENT_RESTAURANT"
    r = add(client, token, "D0102", clear_cart_first=True)
    assert r.status_code == 200
    cart = r.json()["cart"]
    assert cart["restaurant_id"] == "R005" and [i["dish_id"] for i in cart["items"]] == ["D0102"]


def test_quantity_limit(client, make_token):
    token = make_token(diet="veg", allergens=[], city="Pune", budget=5000)
    assert add(client, token, "D2208", 6).status_code == 200
    r = add(client, token, "D2208", 6)
    assert r.status_code == 422 and r.json()["error"] == "QUANTITY_LIMIT"
    r = add(client, token, "D2208", 11, "set")  # schema limit
    assert r.status_code == 422 and r.json()["error"] == "INVALID_REQUEST"
    assert client.get("/api/cart", headers=H(token)).json()["items"][0]["quantity"] == 6


def test_unknown_dish_404(client, make_token):
    r = add(client, make_token(), "D9999")
    assert r.status_code == 404 and r.json()["error"] == "NOT_FOUND"


def test_carts_are_per_user(client, make_token):
    a, b = make_token(diet="veg", allergens=[]), make_token(diet="veg", allergens=[])
    add(client, a, "D2208")
    assert client.get("/api/cart", headers=H(b)).json()["items"] == []


def test_profile_change_shows_violation_on_existing_cart(client, make_token):
    token = make_token(diet="nonveg", allergens=[], city="Pune", budget=1000)
    add(client, token, "D2201")
    client.put("/api/me", headers=H(token), json={"city": "Pune", "diet": "veg", "allergens": [],
                                                  "default_budget_inr": 1000})
    cart = client.get("/api/cart", headers=H(token)).json()
    assert not cart["valid"] and cart["violations"][0]["kind"] == "diet"


# ---------------------------------------------------------------- MCP cart tools

def test_mcp_add_and_view_cart(client, make_token):
    token = make_token(diet="veg", allergens=["peanut"], city="Pune", budget=500)
    r = mcp_call(client, token, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": "D2208", "quantity": 1}})
    res = r.json()["result"]
    assert not res.get("isError"), res
    assert res["structuredContent"]["cart"]["total_inr"] == 272

    r = mcp_call(client, token, "tools/call", {"name": "view_cart", "arguments": {}})
    assert r.json()["result"]["structuredContent"]["items"][0]["dish_id"] == "D2208"
    # Same cart through REST: one source of truth.
    assert client.get("/api/cart", headers=H(token)).json()["total_inr"] == 272


def test_mcp_add_allergen_is_tool_error(client, make_token):
    token = make_token(diet="veg", allergens=["peanut"], city="Pune")
    r = mcp_call(client, token, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": "D0102"}})
    res = r.json()["result"]
    assert res["isError"] and "ALLERGEN: 'Vada Pav' contains peanut" in res["content"][0]["text"]


def test_mcp_quantity_schema_max_is_10(client, make_token):
    r = mcp_call(client, make_token(), "tools/list")
    tool = next(t for t in r.json()["result"]["tools"] if t["name"] == "add_to_cart")
    assert tool["inputSchema"]["properties"]["quantity"]["maximum"] == 10


# ---------------------------------------------------------------- search filters and ETA

def search(client, token, **args):
    r = mcp_call(client, token, "tools/call", {"name": "search_restaurants", "arguments": args})
    res = r.json()["result"]
    assert not res.get("isError"), res
    return res["structuredContent"]


def test_eta_matches_documented_formula(client, make_token):
    out = search(client, make_token(city="Pune"), limit=50)
    r089 = next(x for x in out["restaurants"] if x["restaurant_id"] == "R089")
    assert r089["eta_min"] == 26  # worked example in ARCHITECTURE.md
    lat, lng = geo.city_centre("Pune")
    km = geo.road_distance_km(lat, lng, 18.50863, 73.85968)
    assert r089["distance_km"] == round(km, 2) and r089["eta_min"] == 15 + geo.travel_minutes(km) + 5


def test_search_is_city_scoped_and_includes_closed_by_default(client, make_token):
    out = search(client, make_token(city="Pune"), limit=50)
    assert out["count"] == 20 and all(x["city"] == "Pune" for x in out["restaurants"])
    closed = [x for x in out["restaurants"] if not x["is_open"]]
    assert [x["restaurant_id"] for x in closed] == ["R065"]
    assert out["restaurants"][-1]["restaurant_id"] == "R065"  # open restaurants sort first
    assert all(x["is_open"] for x in search(client, make_token(city="Pune"), open_now_only=True, limit=50)["restaurants"])


def test_search_filters(client, make_token):
    t = make_token(city="Pune")
    for x in search(client, t, cuisine="Chinese", limit=50)["restaurants"]:
        assert "chinese" in x["cuisine"].lower()
    for x in search(client, t, min_rating=4.5, limit=50)["restaurants"]:
        assert x["rating"] >= 4.5
    out = search(client, t, max_eta_min=30, limit=50)
    assert out["count"] >= 1 and all(x["eta_min"] <= 30 for x in out["restaurants"])
    for x in search(client, t, max_price=150, limit=50)["restaurants"]:
        assert x["cheapest_dish_inr"] <= 150
    assert search(client, t, query="Spice Express")["restaurants"][0]["restaurant_id"] == "R089"


def test_cors_preflight_for_web_origin(client):
    r = client.options("/api/cart", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
                                             "Access-Control-Request-Headers": "authorization,content-type"})
    assert r.status_code == 200 and r.headers["access-control-allow-origin"] == "http://localhost:3000"
    r = client.options("/api/cart", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in r.headers
