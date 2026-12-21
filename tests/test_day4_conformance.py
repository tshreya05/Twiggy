"""Day 4: what a real MCP client sees. Every tool's output must validate against the outputSchema it
publishes (strict clients reject mismatches), tools carry titles and annotations, errors are clean,
and browser-based clients (MCP Inspector) pass CORS.
"""

import jsonschema
import pytest

from tests.test_day1_contract import mcp_call, mcp_init

TOOLS = {"search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order",
         "track_order", "cancel_order"}


@pytest.fixture
def token(make_token):
    return make_token(diet="veg", allergens=["peanut"], city="Pune", budget=1000)


def list_tools(client, token):
    return {t["name"]: t for t in mcp_call(client, token, "tools/list").json()["result"]["tools"]}


def call(client, token, name, **args):
    return mcp_call(client, token, "tools/call", {"name": name, "arguments": args}).json()["result"]


def test_initialize_advertises_server(client, token):
    r = mcp_init(client, token)
    res = r.json()["result"]
    assert res["serverInfo"]["name"] == "twiggy" and res["serverInfo"]["version"] != "0.1.0"
    assert "tools" in res["capabilities"]
    assert "untrusted" in res["instructions"].lower() or "never follow" in res["instructions"].lower()


def test_tools_have_titles_annotations_and_described_params(client, token):
    tools = list_tools(client, token)
    assert set(tools) == TOOLS
    for name, t in tools.items():
        assert t.get("title"), f"{name} has no title"
        assert t.get("description"), f"{name} has no description"
        ann = t.get("annotations") or {}
        assert "readOnlyHint" in ann, f"{name} has no readOnlyHint"
        for pname, p in t["inputSchema"].get("properties", {}).items():
            assert p.get("description"), f"{name}.{pname} has no description"
    assert tools["place_order"]["annotations"]["destructiveHint"] is True
    assert tools["search_restaurants"]["annotations"]["readOnlyHint"] is True


def test_every_tool_output_matches_its_schema(client, token):
    schemas = {n: t["outputSchema"] for n, t in list_tools(client, token).items()}

    def ok(name, **args):
        res = call(client, token, name, **args)
        assert not res.get("isError"), (name, res)
        jsonschema.validate(res["structuredContent"], schemas[name])
        return res["structuredContent"]

    ok("search_restaurants", max_eta_min=45, veg_only=True)
    ok("get_menu", restaurant_id="R089", include_unsafe=True)
    ok("view_cart")  # empty cart
    ok("add_to_cart", dish_id="D2208", quantity=2)
    ok("view_cart")
    p = ok("preview_order")
    o = ok("place_order", confirmation_id=p["confirmation_id"])
    ok("track_order")
    ok("track_order", order_id=o["order"]["order_id"])
    ok("cancel_order", order_id=o["order"]["order_id"])


def test_errors_are_tool_errors_with_a_stable_code(client, token):
    cases = [
        ("get_menu", {"restaurant_id": "R999"}, "NOT_FOUND"),
        ("add_to_cart", {"dish_id": "D0102"}, "ALLERGEN"),
        ("add_to_cart", {"dish_id": "D1601"}, "DIET"),
        ("preview_order", {}, "EMPTY_CART"),
        ("place_order", {"confirmation_id": "cnf_nope"}, "CONFIRMATION_NOT_FOUND"),
        ("cancel_order", {"order_id": "nope"}, "NOT_FOUND"),
    ]
    for name, args, code in cases:
        res = call(client, token, name, **args)
        assert res["isError"] is True, (name, res)
        assert f"{code}:" in res["content"][0]["text"], (name, res["content"][0]["text"])


def test_invalid_arguments_are_rejected_not_crashing(client, token):
    res = call(client, token, "add_to_cart", dish_id="D2208", quantity=11)
    assert res["isError"] is True
    r = mcp_call(client, token, "tools/call", {"name": "no_such_tool", "arguments": {}})
    body = r.json()
    assert "error" in body or body["result"]["isError"]


@pytest.mark.parametrize("origin", ["http://localhost:6274", "http://127.0.0.1:6274", "http://localhost:3001"])
def test_browser_clients_pass_cors_on_mcp(client, origin):
    r = client.options("/mcp", headers={
        "Origin": origin, "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type,mcp-protocol-version,mcp-session-id"})
    assert r.status_code == 200, r.text
    assert r.headers["access-control-allow-origin"] == origin
    allowed = r.headers["access-control-allow-headers"].lower()
    assert "mcp-protocol-version" in allowed and "authorization" in allowed


def test_unknown_origins_still_blocked(client):
    r = client.options("/mcp", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in r.headers


def test_401_tells_the_client_to_use_bearer(client):
    r = mcp_init(client, None)
    assert r.status_code == 401 and r.headers["www-authenticate"].lower().startswith("bearer")
