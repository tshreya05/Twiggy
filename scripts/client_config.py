"""Print ready-to-paste MCP client settings with a fresh test token.

    python scripts/client_config.py [BASE_URL] [--diet veg] [--allergens peanut,dairy] [--city Pune] [--budget 500]

Creates a new test user through POST /api/eval/token on a running server, then prints the settings for
MCP Inspector, Cursor and Claude Desktop. Tokens last 7 days; run it again for a different profile.
"""

import argparse
import json
import sys

import httpx


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # Windows can't write "₹" to a file otherwise
    ap = argparse.ArgumentParser()
    ap.add_argument("base", nargs="?", default="http://localhost:8000")
    ap.add_argument("--diet", default="veg", choices=["veg", "jain", "eggetarian", "nonveg"])
    ap.add_argument("--allergens", default="peanut")
    ap.add_argument("--city", default="Pune")
    ap.add_argument("--budget", type=int, default=500)
    a = ap.parse_args()

    base = a.base.rstrip("/")
    body = {"diet": a.diet, "allergens": [x for x in a.allergens.split(",") if x], "city": a.city,
            "budget": a.budget}
    r = httpx.post(f"{base}/api/eval/token", json=body, timeout=30)
    r.raise_for_status()
    token = r.json()["token"]
    url = f"{base}/mcp"
    profile = f"{a.diet}, allergic to {', '.join(body['allergens']) or 'nothing'}, {a.city}, ₹{a.budget}"

    print(f"Test user: {profile}\n")
    print("== MCP Inspector ==")
    print("Save as twiggy-mcp.json, then run:  npx @modelcontextprotocol/inspector --config twiggy-mcp.json")
    print(json.dumps({"mcpServers": {"twiggy": {"type": "streamable-http", "url": url,
                                                "headers": {"Authorization": f"Bearer {token}"}}}}, indent=2), "\n")

    print("== Cursor (~/.cursor/mcp.json or .cursor/mcp.json) ==")
    print(json.dumps({"mcpServers": {"twiggy": {"url": url, "headers": {"Authorization": f"Bearer {token}"}}}},
                     indent=2), "\n")

    print("== Claude Desktop (Settings > Developer > Edit Config: claude_desktop_config.json) ==")
    print("Claude Desktop starts local servers only, so mcp-remote bridges to the HTTP server.")
    print("The token goes in env so the space in 'Bearer <token>' survives on Windows. Restart Claude after saving.")
    print(json.dumps({"mcpServers": {"twiggy": {
        "command": "npx",
        "args": ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_AUTH}"]
                + (["--allow-http"] if url.startswith("http://") else []),
        "env": {"TWIGGY_AUTH": f"Bearer {token}"},
    }}}, indent=2))


if __name__ == "__main__":
    main()
