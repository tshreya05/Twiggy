"""The Browse page's search and menus: same results and same safety rules as the MCP tools."""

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


def test_bad_input(client, user):  # noqa: F811
    t = user()
    assert client.get("/api/restaurants/R999/menu", headers=H(t)).status_code == 404
    assert client.get("/api/restaurants", headers=H(t), params={"min_spice": 9}).status_code == 422
