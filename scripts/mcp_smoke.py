"""Smoke test against a running server with a real MCP client over Streamable HTTP.

    python scripts/mcp_smoke.py [BASE_URL]      (default http://localhost:8000)

Uses a fresh eval user (veg, peanut allergy, Pune, ₹500) and the team dataset (data/twiggy_v1):
search -> menu -> a refused peanut dish -> add -> preview -> place -> track -> cancel.
Exits non-zero on the first unexpected result.
"""

import asyncio
import sys

import httpx
from mcp import Client
from mcp.client.oauth._bearer import BearerAuth


async def call(c, name, args=None, expect_error=False):
    res = await c.call_tool(name, args or {})
    if res.is_error != expect_error:
        raise SystemExit(f"{name}: unexpected {'error' if res.is_error else 'success'}: {res.content[0].text}")
    return res.content[0].text if res.is_error else res.structured_content


async def main(base: str) -> None:
    token = httpx.post(f"{base}/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Pune",
                                                        "budget": 500}, timeout=30).json()["token"]
    print("token: ok")
    async with Client(f"{base}/mcp", auth=BearerAuth(token)) as c:
        tools = await c.list_tools()
        print("tools:", ", ".join(t.name for t in tools.tools))

        data = await call(c, "search_restaurants", {"max_eta_min": 45, "veg_only": True})
        print(f"search: {data['count']} restaurants in {data['city']}")
        for r in data["restaurants"][:3]:
            print(f"  {r['restaurant_id']}  {r['name']:<22} eta {r['eta_min']:>3} min  open={r['is_open']}")

        menu = await call(c, "get_menu", {"restaurant_id": "R089", "max_price": 300})
        print(f"menu R089: {len(menu['dishes'])} safe dishes under ₹300, {menu['hidden_unsafe_count']} hidden")

        err = await call(c, "add_to_cart", {"dish_id": "D0102"}, expect_error=True)
        print("add peanut dish D0102 refused:", err.split(": ", 1)[-1])

        cart = (await call(c, "add_to_cart", {"dish_id": "D2208"}))["cart"]
        print(f"cart: {cart['restaurant_name']}, ₹{cart['total_inr']}, eta {cart['eta_min']} min")

        p = await call(c, "preview_order")
        print(f"preview: {p['confirmation_id'][:12]}…  ₹{p['total_inr']}  extra confirmation={p['requires_extra_confirmation']}")

        o = (await call(c, "place_order", {"confirmation_id": p["confirmation_id"]}))["order"]
        print(f"placed: {o['order_id']}  {o['status']}")
        err = await call(c, "place_order", {"confirmation_id": p["confirmation_id"]}, expect_error=True)
        print("reusing the confirmation refused:", err.split(": ", 2)[1])

        t = await call(c, "track_order")
        print(f"track: {t['order']['status']}, about {t['minutes_remaining']} min left")
        x = await call(c, "cancel_order", {"order_id": o["order_id"]})
        print(f"cancel: {x['order']['status']}")
    print("smoke: all good")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"))
