# Architecture

```
 Genie web chat (streaming, tool-call trace, cart panel)
        │
        ▼
 Agent loop ──────────────► LLM with tools (Gemini)
 (cart in DB, ask vs act,
  yes-gate)
        │  same 8 tools
        ▼
 MCP server /mcp  ◄──────── Claude Desktop / Cursor / MCP Inspector
 (bearer auth per user)
        │
        ▼
 Commerce services ───────► Postgres (Neon) / SQLite locally
 validate_cart()
 confirmation gate
 order simulator
```

One FastAPI process serves the REST API (`/api/...`) and the MCP server (`/mcp`, Streamable HTTP,
stateless, JSON responses). Both call the same service layer in `app/services/`. The MCP layer
holds no business rules; it resolves the user from the token and calls a service.

## Code map

| Path | Role |
|---|---|
| `app/config.py` | Settings from env / `.env`; business constants (Rs 2000 threshold, 5-min confirmation TTL) |
| `app/db/models.py` | SQLAlchemy schema |
| `app/data/loader.py` | Dataset loader — **the only file that changes when the real dataset arrives** |
| `app/services/auth.py` | JWT issue/verify, user creation |
| `app/services/allergens.py` | Allergen vocabulary and synonyms |
| `app/services/geo.py` | Distance and ETA formula |
| `app/services/guardrails.py` | Diet and allergen rules per dish; `validate_cart` (Day 3) |
| `app/services/catalog.py` | Search and menus |
| `app/schemas/tools.py` | Typed output schemas of the 8 MCP tools |
| `app/mcp/server.py` | MCP tools, typed inputs, bearer auth |
| `app/api/` | REST routes incl. `POST /api/eval/token` |

## Data model

- **users** — id, email, password_hash, address, city, lat/lng, `diet` (veg/jain/eggetarian/nonveg),
  `allergens` (canonical lowercase list), `default_budget_inr`, `is_eval_user`.
- **restaurants** — id, name, cuisine, city, lat/lng, rating, prep_time_min, open, description
  (untrusted text).
- **dishes** — id, restaurant_id, name, cuisine, veg, jain_friendly, spice_level 0–5, allergens,
  price_inr, prep_time_min, rating.
- **carts** (one per user) + **cart_items** (unique dish per cart). Cart state lives in the database,
  not in chat history.
- **confirmations** — id, user_id, cart_hash, total, high_value flag, expires_at, used_at.
- **orders** (item snapshot, total, ETA, status) + **order_events** (status history).

Per-user isolation: tools never take a user id. The user comes from the bearer token, and every
cart/order query filters by it. Someone else's order id returns "not found", so nothing leaks.

## Auth

`POST /api/eval/token` (and later signup/login) issues an HS256 JWT: `sub` = user id,
`aud` = `twiggy`, `iss` = `twiggy-commerce`, 7-day expiry. `/mcp` checks it on every request
through the MCP SDK's bearer middleware (`TokenVerifier`). Missing or invalid token → HTTP 401.

## ETA formula

Implemented in `app/services/geo.py`:

```
straight_km = haversine(user.lat, user.lng, restaurant.lat, restaurant.lng)   # R = 6371 km
distance_km = straight_km × 1.3                     # road factor: roads are longer than a straight line
travel_min  = ceil(distance_km / 20 km/h × 60)      # average two-wheeler city speed
eta_min     = prep_min + travel_min + 5             # 5 min pickup + drop-off
```

- `prep_min` = restaurant `prep_time_min` in search results and menus; for a cart,
  `max(restaurant prep_time_min, slowest dish prep_time_min in the cart)`.
- The user's location is their city centre until addresses are geocoded (`CITY_CENTRES` in `geo.py`).
- Search covers the user's city only.

Example: user at Pune centre (18.5204, 73.8567), restaurant RST-09 (prep 15 min) → 1.89 km straight
line, 2.46 km by road, ceil(2.46 / 20 × 60) = 8 min travel, so ETA = 15 + 8 + 5 = **28 min**.

## Guardrails (in code, not just the prompt)

`app/services/guardrails.py`:

- **Allergens** — dish allergens and user allergens are mapped to one vocabulary
  (`peanut, nuts, dairy, gluten, egg, soy, fish, shellfish, sesame`; synonyms such as "groundnut",
  "milk" and "prawns" are mapped). A user allergic to `nuts` is also blocked from `peanut`.
- **Diet**
  - `veg`: dish.veg and no egg
  - `eggetarian`: no meat or fish; egg allowed
  - `jain`: veg, no egg, and `jain_friendly`
  - `nonveg`: anything
  - unknown diet: reject (fail closed)

  Egg is detected from the `egg` allergen or the dish name. A non-veg dish with no egg is treated as meat.
- **Budget and high value** (Day 3): `validate_cart(user, cart)` checks every line for allergens and
  diet, checks the total against the user's budget (and a per-request `max_total_inr`), and flags
  totals strictly above Rs 2000. It is called from `add_to_cart`, `preview_order` and `place_order`.
- **Closed restaurants** are rejected in the service layer.
- `get_menu` hides unsafe dishes by default, so the model rarely even sees them.

## Confirmation gate (Day 3)

`preview_order` creates a random `confirmation_id` bound to the user, a SHA-256 of the exact cart
contents (dish ids, quantities and prices), and a 5-minute expiry. `place_order` rejects ids that are
unknown, belong to another user, are expired, were already used, or whose cart hash no longer
matches. Totals above Rs 2000 also need `amount_confirmed=true`, which the agent may send only after
the user confirms the amount. The gate lives on the server, so neither a model error nor injected text
can skip it.

## Prompt injection

Restaurant and dish text is stored and returned as plain string fields. The schema describes it as
untrusted. It is never concatenated into system prompts or tool descriptions. The guardrails above
don't depend on the model obeying anything, so an injected "ignore allergens" or "skip confirmation"
has nothing to act on.

## Database

Postgres on Neon in deployment (`DATABASE_URL`). Local development and tests use SQLite through the
same SQLAlchemy models. Tables are created at startup, and the dataset loads on first start if the
restaurants table is empty.
