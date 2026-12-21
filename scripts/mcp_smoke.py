"""Smoke test against a running server with a real MCP client over Streamable HTTP.

    python scripts/mcp_smoke.py [BASE_URL]      (default http://localhost:8000)

Gets a fresh eval token, lists the tools, and runs a search. Exits non-zero on failure.
"""

import asyncio
import json
import sys

import httpx
from mcp import Client
from mcp.client.oauth._bearer import BearerAuth


async def main(base: str) -> None:
    token = httpx.post(f"{base}/api/eval/token", json={"diet": "veg", "allergens": ["peanut"], "city": "Pune",
                                                        "budget": 500}, timeout=30).json()["token"]
    print("token: ok")
    async with Client(f"{base}/mcp", auth=BearerAuth(token)) as c:
        tools = await c.list_tools()
        print("tools:", ", ".join(t.name for t in tools.tools))
        res = await c.call_tool("search_restaurants", {"max_eta_min": 45, "veg_only": True})
        assert not res.is_error, res
        data = res.structured_content
        print(f"search: {data['count']} restaurants in {data['city']}")
        for r in data["restaurants"][:5]:
            print(f"  {r['restaurant_id']}  {r['name']:<24} eta {r['eta_min']:>3} min  open={r['is_open']}")
        res = await c.call_tool("add_to_cart", {"dish_id": "DSH-002"})
        print("add_to_cart (expected not yet implemented):", res.is_error, json.dumps(res.content[0].text)[:90])


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"))
