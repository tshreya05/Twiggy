"""Day 1 contract tests: token endpoint (TC-TOK-*), MCP auth (TC-AUTH-01/02), tool schemas."""

import json

import pytest

MCP_HEADERS = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json",
               "MCP-Protocol-Version": "2025-06-18"}


def mcp_call(client, token: str | None, method: str, params: dict | None = None):
    headers = dict(MCP_HEADERS)
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    return client.post("/mcp", headers=headers, content=json.dumps(body))


def mcp_init(client, token):
    return mcp_call(client, token, "initialize", {
        "protocolVersion": "2025-06-18", "capabilities": {},
        "clientInfo": {"name": "pytest", "version": "0"}})


# ---- token endpoint ---------------------------------------------------------------

def test_tok01_valid_profile_returns_token(client):
    r = client.post("/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Pune", "budget": 500})
    assert r.status_code == 200
    assert isinstance(r.json()["token"], str) and r.json()["token"]


@pytest.mark.parametrize("diet", ["veg", "jain", "eggetarian", "nonveg"])
def test_tok02_all_four_diets_accepted(client, diet):
    r = client.post("/api/eval/token", json={"diet": diet, "allergens": [], "city": "Pune", "budget": 500})
    assert r.status_code == 200


def test_tok03_unknown_diet_rejected(client):
    r = client.post("/api/eval/token", json={"diet": "vegan", "allergens": [], "city": "Pune", "budget": 500})
    assert r.status_code in (400, 422)
    assert "token" not in r.json()


def test_tok04_missing_budget_rejected(client):
    r = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Pune"})
    assert r.status_code in (400, 422)


def test_tok05_each_call_creates_fresh_user(client):
    body = {"diet": "veg", "allergens": [], "city": "Pune", "budget": 500}
    a, b = client.post("/api/eval/token", json=body).json(), client.post("/api/eval/token", json=body).json()
    assert a["token"] != b["token"] and a["user_id"] != b["user_id"]


def test_unknown_city_rejected(client):
    r = client.post("/api/eval/token", json={"diet": "veg", "allergens": [], "city": "Atlantis", "budget": 500})
    assert r.status_code == 422


# ---- MCP auth --------------------------------------------------------------------

def test_auth01_no_token_is_401(client):
    assert mcp_init(client, None).status_code == 401


def test_auth02_invalid_token_is_401(client):
    assert mcp_init(client, "invalid-token").status_code == 401


def test_tok06_token_works_for_mcp_search(client, make_token):
    token = make_token()
    assert mcp_init(client, token).status_code == 200
    r = mcp_call(client, token, "tools/call", {"name": "search_restaurants", "arguments": {}})
    assert r.status_code == 200, r.text
    result = r.json()["result"]
    assert not result.get("isError"), result
    data = result["structuredContent"]
    assert data["city"] == "Pune" and data["count"] >= 1
    assert all(x["city"] == "Pune" for x in data["restaurants"])


def test_eight_tools_with_typed_schemas(client, make_token):
    token = make_token()
    r = mcp_call(client, token, "tools/list")
    tools = {t["name"]: t for t in r.json()["result"]["tools"]}
    assert set(tools) == {"search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order",
                          "place_order", "track_order", "cancel_order"}
    for t in tools.values():
        assert t["inputSchema"]["type"] == "object"
        assert t["outputSchema"]["type"] == "object"


def test_menu_hides_unsafe_dishes_for_user(client, make_token):
    """A veg user with a peanut allergy never sees non-veg or peanut dishes unless asking for them."""
    token = make_token(diet="veg", allergens=["peanut"])
    r = mcp_call(client, token, "tools/call", {"name": "get_menu", "arguments": {"restaurant_id": "RST-01"}})
    menu = r.json()["result"]["structuredContent"]
    assert menu["dishes"], "expected some safe dishes"
    for d in menu["dishes"]:
        assert d["veg"] and not d["contains_egg"] and "peanut" not in d["allergens"]
        assert d["safe_for_user"]
