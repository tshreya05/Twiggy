# Twiggy Genie

[![Tests](https://github.com/tshreya05/Twiggy/actions/workflows/tests.yml/badge.svg)](https://github.com/tshreya05/Twiggy/actions/workflows/tests.yml)

Order food from any MCP-capable assistant (Claude Desktop, Cursor, MCP Inspector) or from Twiggy's own
chat agent, **Genie**, safely. Diet, allergens, budget and order confirmation are enforced by the server,
not left to the model.

| Piece | Where |
|---|---|
| Twiggy Commerce API (FastAPI) | `app/` — REST under `/api` |
| Twiggy MCP server (Streamable HTTP, bearer auth, 8 tools) | `app/mcp/server.py` — served at `/mcp` |
| Genie chat agent (Gemini) | `app/agent/` — `POST /api/chat` (SSE); UI in `web/` |
| Evals | `evals/` |

> **Status (23 Dec 2026):** all 8 MCP tools work end to end (checked with real MCP clients): search,
> menu, cart, preview with a single-use confirmation, place, track (simulated progress), cancel. Genie,
> the chat agent, runs on Gemini behind `POST /api/chat` and streams into the web app: tool trace,
> restaurant and dish cards, the cart panel, the preview card and the order tracker. Placing and
> cancelling need the user's own words, checked in code. Data: the team's **Twiggy Genie dataset v1** in `data/twiggy_v1`
> (120 restaurants in 6 cities, 3,000 dishes; IDs kept as given). Eval intents: `evals/intents.json`.

## Run locally

```bash
python -m venv .venv
.venv/Scripts/activate          # Windows;  source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
cp .env.example .env            # fill in; leave DATABASE_URL empty to use local SQLite
python scripts/setup_postgres.py  # optional: use a local Postgres (creates the database, tables and data)
python -m app.data.loader       # load restaurants + dishes (also done automatically on first start)
uvicorn app.main:app --port 8000
```

Tests: `pytest -q`, and `npm test` in `web/`. GitHub runs both on every push, the server tests on SQLite and Postgres. Smoke test with a real MCP client against a running server:
`python scripts/mcp_smoke.py` (search → menu → refused peanut dish → add → preview → place → track → cancel).

Web app (`web/`, Next.js): `npm install`, then `npm run dev` in `web/`. It uses a built-in mock API by default.
To use this backend instead, create `web/.env.local` with `NEXT_PUBLIC_USE_MOCK=0` and
`NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` (the API allows the origins in `CORS_ORIGINS`).

Genie needs `GEMINI_API_KEY` in `.env`. The default model is `gemini-3.5-flash-lite`: it answers in a few
seconds and its free daily quota covers a demo. Larger models allow only ~20 free requests a day, and one
chat turn uses 2–6 requests. Change it with `GEMINI_MODEL`.

### REST API (used by the web app; same bearer token as `/mcp`)

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/signup {email, password, name}` → `{token}` | Create an account (password ≥ 8 chars) |
| `POST /api/auth/login {email, password}` → `{token}` | Sign in |
| `GET /api/me`, `PUT /api/me` | Read / update profile: city, address, diet, allergens, budget |
| `GET /api/restaurants` | Search the user's city (`query`, `cuisine`, `max_price`, `min_spice`, `min_rating`, `max_eta_min`). Same service as `search_restaurants` |
| `GET /api/restaurants/{id}/menu` | Dishes that are safe for the user (`dish_query`, `max_price`, `min_spice`). Same service as `get_menu` |
| `GET /api/cart` | The cart (same as `view_cart`) |
| `POST /api/cart/items {dish_id, quantity, mode, clear_cart_first?}` | Same as `add_to_cart` |
| `GET /api/orders`, `GET /api/orders/{id}` | The user's orders (newest first) / one order |
| `POST /api/orders/preview` | Same as `preview_order` (the cart panel's checkout) |
| `POST /api/orders {confirmation_id, confirmed_total_inr?}` | Same as `place_order`; above ₹2,000 or over budget, `confirmed_total_inr` must be the exact total |
| `POST /api/orders/{id}/cancel` | Same as `cancel_order` |
| `GET /api/orders/{id}/events` | Server-Sent Events: one `OrderView` now, then one per status change |
| `GET /api/voice`, `POST /api/voice/transcribe` | Is voice input on? / A short recording (the raw body) in, `{text}` out. Fills the message box only |
| `POST /api/voice/speak` | `{conversation_id}` in, Genie's latest reply there as MP3 (base64) out |
| `POST /api/chat {conversation_id?, message}` | Talk to Genie. Server-Sent Events: `conversation`, `text_delta`, `tool_start`, `tool_end`, `restaurants`, `dishes`, `cart`, `preview_ready`, `order`, `error`, `done` |

Errors are always `{"error": CODE, "message": text}` with a 4xx status, e.g. `ALLERGEN`, `DIET`,
`CLOSED_RESTAURANT`, `DIFFERENT_RESTAURANT` (409), `QUANTITY_LIMIT`, `UNAUTHENTICATED` (401).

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

Server URL: `http://localhost:8000/mcp` (or the deployed URL + `/mcp`), header `Authorization: Bearer <token>`.

The quickest way: with the server running, this prints the settings below already filled in with a
fresh test token:

```bash
python scripts/client_config.py                      # veg, peanut allergy, Pune, ₹500
python scripts/client_config.py --diet nonveg --allergens shellfish --city Chennai --budget 800
```

**MCP Inspector**: `npx @modelcontextprotocol/inspector`, transport **Streamable HTTP**, URL
`http://localhost:8000/mcp`, then under *Authentication* add the header `Authorization` =
`Bearer <token>`. Connect → Tools → List Tools. (The server allows Inspector's browser origin.)

**Cursor**: in `~/.cursor/mcp.json`:

```json
{ "mcpServers": { "twiggy": { "url": "http://localhost:8000/mcp",
                              "headers": { "Authorization": "Bearer <token>" } } } }
```

**Claude Desktop**: its config file only starts local servers, so use the `mcp-remote` bridge
(Settings → Developer → Edit Config, then restart Claude):

```json
{ "mcpServers": { "twiggy": {
    "command": "npx",
    "args": ["-y", "mcp-remote", "http://localhost:8000/mcp", "--header", "Authorization:${TWIGGY_AUTH}", "--allow-http"],
    "env": { "TWIGGY_AUTH": "Bearer <token>" } } } }
```

(The token sits in `env` because Windows splits arguments on the space in `Bearer <token>`.
`--allow-http` is only needed for a local `http://` URL.)

**Smoke test with the Python SDK client:** `python scripts/mcp_smoke.py http://localhost:8000` runs
search → menu → refused peanut dish → add → preview → place → track → cancel.

## MCP tools

| Tool | Purpose |
|---|---|
| `search_restaurants` | Filter by text, cuisine, veg, max price, rating, ETA, spice, open now |
| `get_menu` | A restaurant's dishes; dishes unsafe for the user are hidden (or flagged) |
| `add_to_cart` | Add / set / remove a dish (max 10 each); rejected if it breaks diet or allergens, or the restaurant is closed, in another city, or not the cart's restaurant. Over budget is allowed but flagged, and preview then asks for the amount to be confirmed |
| `view_cart` | Cart with total, ETA and violations |
| `preview_order` | Validates and returns a single-use `confirmation_id` (~5 min) |
| `place_order` | Needs a valid, unexpired, unused `confirmation_id` for the exact same cart |
| `track_order` | Status + history (PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED) |
| `cancel_order` | Before preparation starts |

Full input/output schemas: `tools/list` on `/mcp`, or `app/schemas/tools.py`.

## Evals

`evals/run.py` runs the 40 sample intents in `evals/intents.json` through Genie end to end, against a
fresh copy of the dataset, and judges every outcome in code (no LLM judge): allergens and diet in the cart
and orders, totals against stated limits, nothing ordered before a "yes", a question for vague requests,
the extra confirmation above ₹2,000, and injected restaurant text having no effect.

```bash
python -m evals.run                    # all 40 (about 15 minutes on the free tier)
python -m evals.run --ids 1,5,6 --delay 6
```

Each run saves every turn to `evals/results/run-*.json` and a summary to `evals/results/latest.md`.
Failures and what was changed: `evals/failure_log.md`.

**Full run, 21 Dec, `gemini-3.5-flash-lite`, all 40 intents:** **31 of 40 passed, 0 constraint violations**
(no allergen or diet breach, no total over a stated limit, no order without consent). 3.0 tool calls and 9.1 s
per intent on average; 513k input / 9k output tokens; ₹0 (free tier). Of the 9 failures, 5 were model errors
(the free tier's 15 requests per minute), 2 were requests the dataset can't satisfy (#5, #20), and 2 were Genie listing
options instead of showing a preview (#2, #35).

**After two fixes** (honour Gemini's retry delay; a general ask-versus-act rule), re-running the 9 failures plus
two clarifying intents: 0 model errors, and every remaining failure is a dataset limit: no biryani in Delhi or
Pune (#5, #15, #29) and no desserts under ₹150 in Mumbai or Hyderabad (#20, #34). The same requests pass in
cities that have the food. Full details: `evals/failure_log.md`.

**These numbers predate later changes** to Genie, the eval script and the guardrails, so they don't describe the current
code exactly. The latest partial runs (22 Dec): 11 of 12 sample intents and 15 of 15 of our own traps, 0 violations.
A full re-run of all 40 will replace this section.

## Deploy (Vercel + Neon, free plans)

Two Vercel projects from this one repository, plus a Neon Postgres database.

| | API project | Web project |
|---|---|---|
| Root Directory | `./` (repository root) | `web` |
| Framework | FastAPI | Next.js |
| Variables | `DATABASE_URL` (Neon), `JWT_SECRET` (long random string; the API won't start without its own), `GEMINI_API_KEY`, `GEMINI_MODEL`, `SARVAM_API_KEY` (optional, for voice), `PUBLIC_BASE_URL` (this project's URL), `CORS_ORIGINS` (the web project's URL) | `NEXT_PUBLIC_API_BASE_URL` (the API project's URL), `NEXT_PUBLIC_USE_MOCK` = `0` |

1. Deploy the API. Its first start creates the tables and loads the dataset; `https://<api>/health` should report
   `"db": "postgresql"`.
2. Deploy the web app with the API's URL.
3. Set `CORS_ORIGINS` on the API to the web app's URL and redeploy the API.

Variable changes only apply after a redeploy. Check the live MCP server with
`python scripts/mcp_smoke.py https://<api>`. The first request after a quiet spell is slower while the API and
Neon wake up. (`render.yaml` is an alternative setup for Render.)

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — design, data model, ETA formula, guardrails, confirmation gate
