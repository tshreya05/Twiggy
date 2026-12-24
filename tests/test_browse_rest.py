"""The Browse page's search and menus: same results and same safety rules as the MCP tools."""

import csv

from tests.test_day3 import H, tool, user  # noqa: F401  (user is a fixture)


def get(client, token, path, **params):
    r = client.get(f"/api/restaurants{path}", headers=H(token), params=params)
    assert r.status_code == 200, r.text
    return r.json()


def test_sign_in_is_required(client):
    assert client.get("/api/restaurants").status_code == 401
    assert client.get("/api/restaurants/R089/menu").status_code == 401


def test_search_matches_the_mcp_tool(client, user):  # noqa: F811
    t = user(allergens=("peanut",))
    for f in ({}, {"query": "dosa"}, {"cuisine": "Chinese", "max_price": 300}, {"min_spice": 3, "min_rating": 4}):
        ok, mcp = tool(client, t, "search_restaurants", limit=50, **f)
        assert ok and get(client, t, "", **f) == mcp, f
    rs = get(client, t, "")["restaurants"]
    assert rs and {r["city"] for r in rs} == {"Pune"}


def test_menu_hides_unsafe_dishes_and_says_how_many(client, user):  # noqa: F811
    m = get(client, user(), "/R089/menu")  # vegetarian; R089 also sells Rogan Josh
    assert m["dishes"] and all(d["safe_for_user"] and d["veg"] for d in m["dishes"])
    assert m["hidden_unsafe_count"] > 0
    cheap = get(client, user(), "/R089/menu", max_price=300, dish_query="jeera")
    assert cheap["dishes"] and all(d["price_inr"] <= 300 and "Jeera" in d["name"] for d in cheap["dishes"])


def test_the_full_menu_has_every_dish_in_the_dataset(client, user):  # noqa: F811
    with open("data/twiggy_v1/dishes.csv", encoding="utf-8-sig", newline="") as f:
        rows = [d for d in csv.DictReader(f)]
    t = user(diet="jain", allergens=("dairy",))
    for rid in ("R001", "R016", "R089"):
        want = {(d["id"], d["name"], int(d["price"]), int(d["spice_level"]), float(d["rating"])) for d in rows if d["restaurant_id"] == rid}
        got = get(client, t, f"/{rid}/menu", include_unsafe=True)["dishes"]
        assert len(got) == 25 and {(d["dish_id"], d["name"], d["price_inr"], d["spice_level"], d["rating"]) for d in got} == want
        assert all(d["safe_for_user"] or d["blocked_reasons"] for d in got)
    bad = next(d for d in got if not d["safe_for_user"])
    assert client.post("/api/cart/items", headers=H(t), json={"dish_id": bad["dish_id"], "quantity": 1, "mode": "increment"}).status_code >= 400


def test_every_restaurant_in_the_city_can_be_listed(client, user):  # noqa: F811
    t = user(diet="jain", allergens=("dairy", "gluten"))
    rs = get(client, t, "", include_unsafe=True)["restaurants"]
    assert len(rs) == 20
    none = [r for r in rs if r["matching_dish_count"] == 0]
    assert none and all(r["cheapest_dish_inr"] is None for r in none)
    assert len(get(client, t, "")["restaurants"]) == 20 - len(none)


def test_bad_input(client, user):  # noqa: F811
    t = user()
    assert client.get("/api/restaurants/R999/menu", headers=H(t)).status_code == 404
    assert client.get("/api/restaurants", headers=H(t), params={"min_spice": 9}).status_code == 422
