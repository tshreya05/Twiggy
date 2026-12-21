import type {
  CartView, MenuDish, OrderStatus, OrderView, Profile, RestaurantSummary, Violation,
} from "../types";
import { DISHES, RESTAURANTS, type MockState, type SeedDish, type SeedRestaurant, type StoredOrder } from "./seed";

export const STEP_MS = 4000;
export const HIGH_VALUE_INR = 2000;
export const MAX_QUANTITY = 10;

const FLOW: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

const DIET_LABEL: Record<Profile["diet"], string> = {
  veg: "vegetarian", jain: "Jain", eggetarian: "eggetarian", nonveg: "non-vegetarian",
};

export function findDish(id: string): SeedDish | undefined {
  return DISHES.find((d) => d.dish_id === id);
}

export function findRestaurant(id: string | null): SeedRestaurant | undefined {
  return id ? RESTAURANTS.find((r) => r.restaurant_id === id) : undefined;
}

function dietOk(dish: SeedDish, diet: Profile["diet"]): boolean {
  switch (diet) {
    case "nonveg": return true;
    case "eggetarian": return dish.veg || dish.contains_egg;
    case "jain": return dish.veg && dish.jain_friendly;
    default: return dish.veg;
  }
}

function allergenHits(dish: SeedDish, profile: Profile): string[] {
  const mine = profile.allergens.map((a) => a.toLowerCase());
  return dish.allergens.filter((a) => mine.includes(a.toLowerCase()));
}

export function isSafeFor(dish: SeedDish, profile: Profile): boolean {
  return blockedReasons(dish, profile).length === 0;
}

/** Reasons in the contract format, e.g. "ALLERGEN: 'Peanut Chutney Dosa' contains peanut, which you are allergic to". */
export function blockedReasons(dish: SeedDish, profile: Profile): string[] {
  const out: string[] = [];
  const hits = allergenHits(dish, profile);
  if (hits.length > 0) {
    out.push(`ALLERGEN: '${dish.name}' contains ${hits.join(", ")}, which you are allergic to`);
  }
  if (!dietOk(dish, profile.diet)) {
    out.push(`DIET: '${dish.name}' is not suitable for a ${DIET_LABEL[profile.diet]} diet`);
  }
  return out;
}

export function toMenuDish(dish: SeedDish, profile: Profile): MenuDish {
  const reasons = blockedReasons(dish, profile);
  const { restaurant_id: _restaurantId, ...rest } = dish;
  void _restaurantId;
  return { ...rest, allergens: [...dish.allergens], safe_for_user: reasons.length === 0, blocked_reasons: reasons };
}

export function restaurantSummary(r: SeedRestaurant, profile: Profile): RestaurantSummary {
  const dishes = DISHES.filter((d) => d.restaurant_id === r.restaurant_id);
  return {
    ...r,
    cheapest_dish_inr: dishes.length ? Math.min(...dishes.map((d) => d.price_inr)) : null,
    matching_dish_count: dishes.filter((d) => isSafeFor(d, profile)).length,
  };
}

export function buildCartView(state: MockState): CartView {
  const { cart, profile } = state;
  const restaurant = findRestaurant(cart.restaurant_id);
  const items: CartView["items"] = [];
  const violations: Violation[] = [];

  for (const l of cart.lines) {
    const d = findDish(l.dish_id);
    if (!d) continue;
    items.push({
      dish_id: d.dish_id, name: d.name, quantity: l.quantity,
      unit_price_inr: d.price_inr, line_total_inr: d.price_inr * l.quantity,
    });
    for (const reason of blockedReasons(d, profile)) {
      violations.push({
        kind: reason.startsWith("ALLERGEN") ? "allergen" : "diet",
        message: reason.replace(/^[A-Z]+: /, ""),
        dish_id: d.dish_id,
      });
    }
  }

  const total = items.reduce((s, l) => s + l.line_total_inr, 0);
  if (restaurant && !restaurant.is_open) {
    violations.push({
      kind: "closed_restaurant", message: `${restaurant.name} is closed right now`, dish_id: null,
    });
  }
  if (total > profile.default_budget_inr) {
    violations.push({
      kind: "budget",
      message: `Cart total is over your budget of ₹${profile.default_budget_inr.toLocaleString("en-IN")}`,
      dish_id: null,
    });
  }

  return {
    restaurant_id: items.length ? cart.restaurant_id : null,
    restaurant_name: items.length ? (restaurant?.name ?? null) : null,
    items, total_inr: total, budget_inr: profile.default_budget_inr,
    eta_min: items.length && restaurant ? restaurant.eta_min : null,
    valid: violations.length === 0,
    violations,
  };
}

function stepsAt(placed: number, at: number): number {
  return Math.max(0, Math.min(4, Math.floor((at - placed) / STEP_MS)));
}

/** Order progress is a pure function of time: one step every 4 seconds. */
export function deriveOrder(stored: StoredOrder, now: number): OrderView {
  const placed = new Date(stored.placed_at).getTime();
  const cancelledAt = stored.cancelled_at ? new Date(stored.cancelled_at).getTime() : null;
  const reached = stepsAt(placed, cancelledAt !== null ? Math.min(now, cancelledAt) : now);

  const history: OrderView["history"] = [];
  for (let i = 0; i <= reached; i++) {
    history.push({ status: FLOW[i], at: new Date(placed + i * STEP_MS).toISOString() });
  }

  let status: OrderStatus = FLOW[reached];
  if (stored.cancelled_at) {
    status = "CANCELLED";
    history.push({ status: "CANCELLED", at: stored.cancelled_at });
  }

  const { cancelled_at: _cancelledAt, ...base } = stored;
  void _cancelledAt;
  return { ...base, status, history, cancellable: status === "PLACED" || status === "ACCEPTED" };
}
