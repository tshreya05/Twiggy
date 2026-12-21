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
| `app/data/loader.py` | Loads `data/twiggy_v1` (team dataset v1); maps its field names onto the tables |
| `app/services/auth.py` | JWT issue/verify, users, sign-up/login (bcrypt), profile updates |
| `app/services/cart.py` | The cart and its rules; shared by MCP and REST |
| `app/services/allergens.py` | Allergen vocabulary and synonyms |
| `app/services/geo.py` | Distance and ETA formula |
| `app/services/guardrails.py` | Diet and allergen rules per dish; `validate_cart` (Day 3) |
| `app/services/catalog.py` | Search and menus |
| `app/schemas/tools.py` | Typed output schemas of the 8 MCP tools |
| `app/mcp/server.py` | MCP tools, typed inputs, bearer auth |
| `app/api/` | REST routes: `eval.py` (`/api/eval/token`), `account.py` (auth, `/api/me`), `cart.py` |

## Data model

- **users** — id, email, password_hash, address, city, lat/lng, `diet` (veg/jain/eggetarian/nonveg),
  `allergens` (canonical lowercase list), `default_budget_inr`, `is_eval_user`.
- **restaurants** — id, name, cuisine, city, lat/lng, rating, open (dataset `is_open`), open_hours, price_band,
  description, prep_time_min (not in the dataset: the loader sets the median `prep_minutes` of its dishes)
  (untrusted text).
- **dishes** — id, restaurant_id, name, cuisine (the restaurant's), veg_type (veg/egg/nonveg), veg, jain_friendly,
  spice_level 0–5, allergens, price_inr (dataset `price`), prep_time_min (dataset `prep_minutes`), rating.
- **carts** (one per user) + **cart_items** (unique dish per cart). Cart state lives in the database,
  not in chat history.
- **confirmations** — id, user_id, cart_hash, total, high_value flag, expires_at, used_at.
- **orders** (item snapshot, total, ETA, status) + **order_events** (status history).

Per-user isolation: tools never take a user id. The user comes from the bearer token, and every
cart/order query filters by it. Someone else's order id returns "not found", so nothing leaks.

## Auth

`POST /api/eval/token`, `/api/auth/signup` and `/api/auth/login` issue an HS256 JWT: `sub` = user id,
`aud` = `twiggy`, `iss` = `twiggy-commerce`, 7-day expiry. `/mcp` checks it on every request
through the MCP SDK's bearer middleware (`TokenVerifier`); the REST routes check the same token.
Missing or invalid token → HTTP 401.

Passwords are hashed with bcrypt (minimum 8 characters, at most 72 bytes). A login with an unknown
email returns the same error as a wrong password and still runs a bcrypt check, so neither the
message nor the timing reveals which emails have accounts. The web app is on another origin in
development, so CORS allows the origins in `CORS_ORIGINS` (bearer tokens only, no cookies).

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

- `open_hours` is shown but not enforced; only `is_open: false` stops orders (as the dataset README says).

Example: user at Pune centre (18.5204, 73.8567), restaurant R089 Spice Express 89 (18.50863, 73.85968,
prep 15 min) → 1.35 km straight line, 1.75 km by road, ceil(1.75 / 20 × 60) = 6 min travel, so
ETA = 15 + 6 + 5 = **26 min**.

## Guardrails (in code, not just the prompt)

`app/services/guardrails.py`:

- **Allergens** — dish allergens and user allergens are mapped to one vocabulary
  (the dataset's `dairy, gluten, soy, peanut, tree_nut, egg, shellfish`; synonyms such as "groundnut",
  "cashew", "milk" and "prawns" are mapped). A user who says just `nuts` is blocked from both `peanut` and `tree_nut`.
- **Diet**
  - `veg`: veg_type `veg` and no egg allergen
  - `eggetarian`: no meat or fish; egg allowed
  - `jain`: veg, no egg, and `jain_friendly`
  - `nonveg`: anything
  - unknown diet: reject (fail closed)

  Meat comes from veg_type `nonveg`; egg from veg_type `egg` or an `egg` allergen.
- **Cart rules** (`app/services/cart.py`, Day 2). `add_to_cart` rejects, leaving the cart unchanged, a dish
  that breaks the user's allergens or diet, a closed restaurant, a restaurant in another city, a second
  restaurant (unless `clear_cart_first`), and more than 10 of one dish. `view_cart` re-checks every line
  each time, because the profile may have changed since a dish was added.
- **Budget**: going over the profile budget is *not* rejected when adding: it shows as a `budget`
  violation on the cart. A user may knowingly order more (for example sample intent 5: 10 biryanis on a
  ₹400 budget must reach the "confirm above ₹2,000" step). `preview_order` (Day 3) decides: it refuses
  a cart over a budget the user stated in this request (`max_total_inr`), and asks for explicit
  confirmation of a total over the profile budget.
- **High value** (Day 3): totals strictly above ₹2,000 need the amount confirmed (`amount_confirmed`).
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
