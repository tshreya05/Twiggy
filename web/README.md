# Genie web UI

Next.js 15 (App Router), React 19, TypeScript (strict) and Tailwind CSS 4. It lives only in `web/` and does not change the backend.

## Run

```bash
npm i && npm run dev
```

Open http://localhost:3001. Other scripts: `npm run build`, `npm start`, `npm run lint`.

## Tests

```bash
npm test
```

This runs `vitest run` (jsdom environment, `fast-check` for property tests). Tests live in `tests/`. The `@/` alias points to the `web/` root.

## Mock_Switch

Copy `.env.example` to `.env.local` to change settings.

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_USE_MOCK` | `1` (default) uses the in-browser mock API. Any other value uses the real FastAPI backend over HTTP. |
| `NEXT_PUBLIC_API_BASE_URL` | Backend origin for the real API. Empty means same origin. |

To use the real backend: set `NEXT_PUBLIC_USE_MOCK=0` and, if the backend is on another origin, set `NEXT_PUBLIC_API_BASE_URL` (for example `http://localhost:8000`). Restart `npm run dev` after changing env values.

## Demo login

With the mock on, open http://localhost:3001. You are sent to `/login`. Sign in with any email and a password of 6 or more characters (for example `asha@example.com` / `secret1`). A shorter password is rejected with a message. The mock signs you in as the demo profile: Asha, vegetarian, peanut allergy, budget ₹500, Pune. On `/signup` the name you type replaces "Asha".

Mock data is kept in `localStorage` under `genie.mock.v1`. Clear it (or the site data) to reset the cart and orders.

## Mock phrases to try

Type these in the composer. Matching is case-insensitive and by whole word.

| Try | What happens |
|---|---|
| Suggestion: "Something spicy under ₹300, quick" | Words stream in, three tool steps run (`search_restaurants`, `get_menu`, `add_to_cart`), restaurants and dishes appear inline, Schezwan Fried Rice (Dosa Point 35, ₹272) lands in the cart. |
| Suggestion: "My usual from last week" | Rebuilds the cart from the most recent past order. "Reorder my Spice Express 89 order" rebuilds that restaurant's order. |
| Suggestion: "Dinner for two, no dairy" | Shows dairy-free dishes and adds two portions to the cart. |
| Suggestion: "Track my order" | Shows the latest active order, or says no order is on the way. |
| "Add the peanut chikki" | Rejected with the `ALLERGEN` error in the tool trace, and Genie explains why. |
| "no peanut" (for example "spicy, no peanut") | "peanut" right after "no" is not treated as the peanut request, so the spicy flow runs. |
| "make it two" | Sets the latest cart line to quantity 2. Needs a non-empty cart. |
| "preview", then "yes" | `preview` shows the receipt card with a 5 minute countdown. `yes` (or the Place order button) places the order. The status then advances every 4 seconds until Delivered. |

High-value gate (over ₹2000):

1. Send "something spicy" and, in the dish rows, raise the Schezwan Fried Rice (₹272) quantity with the cart stepper to 8. The cart total (₹2,176) goes above ₹2000.
2. Send "preview". The card shows the saffron band "This order is ₹X. Please confirm the amount." and Place order stays disabled until you tick "I confirm ₹X".
3. Confirm by typing the exact amount, for example "yes ₹2,176" (the number can be written `₹2,176`, `Rs 2176` or `2176`). A bare "yes" asks for the amount, and a different amount is refused with a mismatch message. Only the exact total places the order.

While the order is on its way, the Cancel button on `/orders/[id]` works until the order is Preparing.

## Manual checks

Run `npm run dev`, sign in, and check each width in the browser's device toolbar. No horizontal scroll or overlapping text should appear at any of them.

**375 px (phone)**
- The cart is a bottom sheet with a summary line such as `Cart · ₹410 · 2 items`. Tap it to expand and press Escape to close.
- The composer stays at the bottom and does not hide the last message.
- `/orders` shows a stacked list, not a table.
- `/login` and `/signup` stack the form under the editorial panel (the split layout starts at 1024 px, so 768 px is stacked too).

**768 px (tablet)**
- The chat column (about 62%) and the right rail (about 38%) sit side by side with a hairline between them. There is no bottom sheet.
- `/orders` shows the table layout.

**1440 px (desktop)**
- The two-column layout keeps readable line lengths and the top bar shows the profile summary (`Veg · no peanut · ₹500 · Pune`).
- The auth pages show the split layout with the editorial panel on the left.

At every width, also check: keyboard focus shows the chilli ring, the send and stop button is at least 40 px tall, and the preview card, tool trace and order timeline fit without clipping.
