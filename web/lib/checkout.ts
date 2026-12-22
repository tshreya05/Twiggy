import type { ApiError } from "./api/errors";
import type { CartView } from "./api/types";

/** Same restaurant, dishes, quantities and prices. */
export function sameCart(a: CartView, b: CartView): boolean {
  const key = (c: CartView) =>
    JSON.stringify([c.restaurant_id, c.items.map((i) => [i.dish_id, i.quantity, i.unit_price_inr].join(":")).sort()]);
  return key(a) === key(b);
}

/** The server refuses these whatever the user confirms. Going over budget is allowed, with the amount confirmed. */
export function isBlocked(cart: CartView): boolean {
  return cart.violations.some((v) => v.kind === "allergen" || v.kind === "diet" || v.kind === "closed_restaurant");
}

// The server's own messages for these are written for the agent ("Call preview_order first").
const STALE: Record<string, string> = {
  CART_CHANGED: "Your cart changed, so nothing was ordered. Please review it again.",
  CONFIRMATION_EXPIRED: "That preview expired, so nothing was ordered. Please review it again.",
  CONFIRMATION_NOT_FOUND: "Nothing was ordered. Please review your cart again.",
  CONFIRMATION_USED: "This order was already placed.",
  AMOUNT_NOT_CONFIRMED: "Please confirm the amount first. Nothing was ordered.",
};

/** What to tell the user, and whether they need a new preview. After a network error the same one can be retried. */
export function checkoutProblem(e: ApiError): { message: string; startAgain: boolean } {
  if (e.kind === "http" && e.code) {
    return { message: STALE[e.code] ?? e.message, startAgain: e.code !== "AMOUNT_NOT_CONFIRMED" };
  }
  return { message: e.message, startAgain: false };
}
