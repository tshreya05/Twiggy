# Twiggy Genie

Order food from any MCP-capable assistant (Claude Desktop, Cursor, MCP Inspector) or from Twiggy's own
chat agent, **Genie**, safely. Diet, allergens, budget and order confirmation are enforced by the server,
not left to the model.

| Piece | Where |
|---|---|
| Twiggy Commerce API (FastAPI) | `app/` — REST under `/api` |
| Twiggy MCP server (Streamable HTTP, bearer auth, 8 tools) | `app/mcp/server.py` — served at `/mcp` |
| Genie web agent | `web/` (Day 5) |
| Evals | `evals/` (Day 6) |

> **Status (Day 1, 21 Dec):** token endpoint, data model, loader, all 8 tool schemas, and
> `search_restaurants` / `get_menu` work end to end. Cart and order tools return `NOT_IMPLEMENTED`
> until Days 2–3. Data: the team's **Twiggy Genie dataset v1** in `data/twiggy_v1`
> (120 restaurants in 6 cities, 3,000 dishes; IDs kept as given). Eval intents: `evals/intents.json`.

## Run locally

```bash
python -m venv .venv
.venv/Scripts/activate          # Windows;  source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
cp .env.example .env            # fill in; leave DATABASE_URL empty to use local SQLite
python -m app.data.loader       # load restaurants + dishes (also done automatically on first start)
uvicorn app.main:app --port 8000
```

Tests: `pytest -q`

## Get a test token

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":500}'
# -> {"token":"eyJ...","user_id":"..."}
```

- `diet`: `veg` | `jain` | `eggetarian` | `nonveg`
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune (aliases such as Bangalore and New Delhi work)
- `budget`: default budget in INR
- Every call creates a **fresh user**. The token is valid for 7 days and works as the MCP bearer token.

## Connect an MCP client

Server URL: `http://localhost:8000/mcp` (or the deployed URL + `/mcp`)
Header: `Authorization: Bearer <token>`

**MCP Inspector**

```bash
npx @modelcontextprotocol/inspector
```

Transport **Streamable HTTP**, URL `http://localhost:8000/mcp`, then under *Authentication* add header
`Authorization` = `Bearer <token>`. Connect → Tools → List Tools.

**Claude Desktop / Cursor** — add to the client's MCP config:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://localhost:8000/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

(Clients that only speak stdio can use `npx mcp-remote http://localhost:8000/mcp --header "Authorization: Bearer <token>"`.)

**Smoke test with the Python SDK client:** `python scripts/mcp_smoke.py http://localhost:8000`

## MCP tools

| Tool | Purpose |
|---|---|
| `search_restaurants` | Filter by text, cuisine, veg, max price, rating, ETA, spice, open now |
| `get_menu` | A restaurant's dishes; dishes unsafe for the user are hidden (or flagged) |
| `add_to_cart` | Add / set / remove a dish; rejected if it breaks diet, allergens or budget |
| `view_cart` | Cart with total, ETA and violations |
| `preview_order` | Validates and returns a single-use `confirmation_id` (~5 min) |
| `place_order` | Needs a valid, unexpired, unused `confirmation_id` for the exact same cart |
| `track_order` | Status + history (PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED) |
| `cancel_order` | Before preparation starts |

Full input/output schemas: `tools/list` on `/mcp`, or `app/schemas/tools.py`.

## Evals

_Day 6. Results will be reported here with honest numbers._

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — design, data model, ETA formula, guardrails, confirmation gate
