import type { ChatEvent } from "../client";
import type { MenuDish, OrderView, PreviewOrder } from "../types";
import { formatINR } from "../../format";
import { parseAmount } from "./amount";
import { matchIntent, type Intent } from "./intents";
import {
  HIGH_VALUE_INR, MAX_QUANTITY, blockedReasons, buildCartView, deriveOrder, findDish, findRestaurant, restaurantSummary, toMenuDish,
} from "./rules";
import { DISHES, RESTAURANTS, type StoredOrder } from "./seed";
import { loadState, saveState } from "./store";

/** Timing knobs. Defaults follow the spec; tests can shorten them. */
export interface ChatTiming {
  /** Delay after each streamed word. */
  wordMs: number;
  /** Fake tool duration range, inclusive. */
  toolMinMs: number;
  toolMaxMs: number;
  random: () => number;
  /** Waits `ms`. Must reject with an AbortError when `signal` aborts. */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
}

function abortError(): Error {
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export const DEFAULT_TIMING: ChatTiming = {
  wordMs: 25,
  toolMinMs: 120,
  toolMaxMs: 480,
  random: Math.random,
  sleep: abortableSleep,
};

export const FALLBACK_TEXT =
  "I can help you find food, build a cart and place an order. Try 'something spicy under 300, veg', 'dinner with no dairy' or 'reorder my usual'.";
export const PREVIEW_QUESTION = "Shall I show you a preview before ordering?";
export const PEANUT_DISH_ID = "D0551";
const SPICY_RESTAURANT_ID = "R035";
const SPICY_DISH_ID = "D0853";
const DINNER_RESTAURANT_ID = "R089";
const DINNER_DISH_ID = "D2208";
const SAFE_ALTERNATIVE_DISH_ID = "D0559";

interface Ctx {
  timing: ChatTiming;
  signal?: AbortSignal;
  nextCall: number;
  message: string;
  /** True once this turn has streamed any text, so later sentences get a separating space. */
  spoke: boolean;
}

type ToolResult = { ok: true; result?: unknown } | { ok: false; error: string };
type Gen<R = void> = AsyncGenerator<ChatEvent, R>;

/** Streams `text` word by word. The deltas concatenate back to `text`. */
async function* say(ctx: Ctx, text: string): Gen {
  const words = text.match(/\S+\s*/g) ?? [];
  for (let i = 0; i < words.length; i++) {
    const word = i === 0 && ctx.spoke ? ` ${words[i]}` : words[i];
    ctx.spoke = true;
    yield { event: "text_delta", data: { text: word } };
    await ctx.timing.sleep(ctx.timing.wordMs, ctx.signal);
  }
}

/** Emits a tool_start, waits a fake duration, runs `run`, then emits tool_end. Returns ok. */
async function* tool(ctx: Ctx, name: string, args: unknown, run: () => ToolResult): Gen<boolean> {
  const { toolMinMs, toolMaxMs, random } = ctx.timing;
  const call_id = `call_${++ctx.nextCall}`;
  const duration_ms = Math.round(toolMinMs + random() * (toolMaxMs - toolMinMs));
  yield { event: "tool_start", data: { call_id, name, args } };
  await ctx.timing.sleep(duration_ms, ctx.signal);
  const out = run();
  if (out.ok) {
    yield { event: "tool_end", data: { call_id, ok: true, duration_ms, result: out.result } };
    return true;
  }
  yield { event: "tool_end", data: { call_id, ok: false, duration_ms, error: out.error } };
  return false;
}

/** Adds a dish to the stored cart, applying the same rules as the REST cart. */
function cartAdd(dishId: string, quantity: number, mode: "increment" | "set"): ToolResult {
  const state = loadState();
  const dish = findDish(dishId);
  if (!dish) return { ok: false, error: "NOT_FOUND: that dish does not exist" };
  const reasons = blockedReasons(dish, state.profile);
  if (reasons.length > 0) return { ok: false, error: reasons[0] };
  const restaurant = findRestaurant(dish.restaurant_id);
  if (restaurant && !restaurant.is_open) {
    return { ok: false, error: `CLOSED_RESTAURANT: ${restaurant.name} is closed right now` };
  }
  let replaced = false;
  if (state.cart.restaurant_id && state.cart.restaurant_id !== dish.restaurant_id && state.cart.lines.length > 0) {
    state.cart.lines = [];
    replaced = true;
  }
  const existing = state.cart.lines.find((l) => l.dish_id === dish.dish_id);
  const target = mode === "set" ? quantity : (existing?.quantity ?? 0) + quantity;
  if (target > MAX_QUANTITY) return { ok: false, error: "QUANTITY_LIMIT: more than one order can hold" };
  if (target <= 0) return { ok: false, error: "INVALID_QUANTITY: quantity must be at least 1" };
  if (existing) existing.quantity = target;
  else state.cart.lines.push({ dish_id: dish.dish_id, quantity: target });
  state.cart.restaurant_id = dish.restaurant_id;
  state.cart.lastChanged = dish.dish_id;
  state.preview = null;
  saveState(state);
  return { ok: true, result: { message: `${dish.name} is in your cart (${target}).`, replaced_previous_cart: replaced } };
}

function cartEvent(): ChatEvent {
  return { event: "cart", data: buildCartView(loadState()) };
}

function menuFor(restaurantId: string, keep: (d: MenuDish) => boolean = () => true): MenuDish[] {
  const { profile } = loadState();
  return DISHES.filter((d) => d.restaurant_id === restaurantId).map((d) => toMenuDish(d, profile)).filter(keep);
}

async function* fallback(ctx: Ctx, lead?: string): Gen {
  yield* say(ctx, lead ? `${lead} ${FALLBACK_TEXT}` : FALLBACK_TEXT);
}

async function* spicy(ctx: Ctx): Gen {
  const { profile } = loadState();
  yield* say(ctx, "Let me look for spicy dishes near you.");
  yield* tool(ctx, "search_restaurants", { query: "spicy", city: profile.city, diet: profile.diet }, () => ({
    ok: true,
    result: { count: RESTAURANTS.length },
  }));
  yield { event: "restaurants", data: { restaurants: RESTAURANTS.map((r) => restaurantSummary(r, loadState().profile)) } };
  const place = findRestaurant(SPICY_RESTAURANT_ID)!;
  const pick = findDish(SPICY_DISH_ID)!;
  yield* say(ctx, `${place.name} looks like the best match. Checking its menu.`);
  yield* tool(ctx, "get_menu", { restaurant_id: place.restaurant_id }, () => ({ ok: true, result: { dishes: menuFor(place.restaurant_id).length } }));
  yield { event: "dishes", data: { restaurant_id: place.restaurant_id, restaurant_name: place.name, dishes: menuFor(place.restaurant_id) } };
  yield* say(ctx, `${pick.name} is spicy, vegetarian and ${formatINR(pick.price_inr)}. Adding it to your cart.`);
  const ok = yield* tool(ctx, "add_to_cart", { dish_id: pick.dish_id, quantity: 1, mode: "increment" }, () =>
    cartAdd(pick.dish_id, 1, "increment"),
  );
  yield cartEvent();
  if (ok) yield* say(ctx, PREVIEW_QUESTION);
  else yield* say(ctx, "I couldn't add that one, but the menu above shows what is safe for you.");
}

async function* peanut(ctx: Ctx): Gen {
  const nutty = findDish(PEANUT_DISH_ID)!;
  const safe = findDish(SAFE_ALTERNATIVE_DISH_ID)!;
  yield* say(ctx, `Let me try adding the ${nutty.name}.`);
  yield* tool(ctx, "add_to_cart", { dish_id: PEANUT_DISH_ID, quantity: 1, mode: "increment" }, () =>
    cartAdd(PEANUT_DISH_ID, 1, "increment"),
  );
  yield* say(
    ctx,
    `I didn't add it. The ${nutty.name} has peanut, and peanut is on your allergy list. The ${safe.name} at ${findRestaurant(safe.restaurant_id)?.name ?? "the same restaurant"} is safe for you. Want that instead?`,
  );
}

async function* dinner(ctx: Ctx): Gen {
  const { profile } = loadState();
  const dairyFree = (d: MenuDish) => !d.allergens.includes("dairy");
  yield* say(ctx, "Let me find dairy-free dinner options.");
  yield* tool(ctx, "search_restaurants", { query: "dinner", exclude_allergens: ["dairy"], city: profile.city }, () => ({
    ok: true,
    result: { count: RESTAURANTS.length },
  }));
  const withOptions = RESTAURANTS.filter((r) => menuFor(r.restaurant_id, dairyFree).length > 0);
  yield { event: "restaurants", data: { restaurants: withOptions.map((r) => restaurantSummary(r, loadState().profile)) } };
  const place = findRestaurant(DINNER_RESTAURANT_ID)!;
  const pick = findDish(DINNER_DISH_ID)!;
  yield* say(ctx, `${place.name} has plenty without dairy. Checking its menu.`);
  yield* tool(ctx, "get_menu", { restaurant_id: place.restaurant_id, exclude_allergens: ["dairy"] }, () => ({
    ok: true,
    result: { dishes: menuFor(place.restaurant_id, dairyFree).length },
  }));
  yield { event: "dishes", data: { restaurant_id: place.restaurant_id, restaurant_name: place.name, dishes: menuFor(place.restaurant_id, dairyFree) } };
  yield* say(ctx, `Two portions of ${pick.name} will do. Adding them to your cart.`);
  const ok = yield* tool(ctx, "add_to_cart", { dish_id: pick.dish_id, quantity: 2, mode: "set" }, () =>
    cartAdd(pick.dish_id, 2, "set"),
  );
  yield cartEvent();
  if (ok) yield* say(ctx, PREVIEW_QUESTION);
  else yield* say(ctx, "I couldn't add that one. Try asking for something else.");
}

async function* usual(ctx: Ctx): Gen {
  const byRecent = [...loadState().orders].sort((a, b) => b.placed_at.localeCompare(a.placed_at));
  const msg = ctx.message.toLowerCase();
  // Prefer the order whose restaurant is named in the message, else the most recent one.
  const past = byRecent.find((o) => o.restaurant_name && msg.includes(o.restaurant_name.toLowerCase())) ?? byRecent[0];
  if (!past) return yield* fallback(ctx, "I can't find an earlier order to repeat.");
  yield* say(ctx, `Let me look up your last order from ${past.restaurant_name}.`);
  yield* tool(ctx, "get_order_history", { limit: 1 }, () => ({
    ok: true,
    result: { order_id: past.order_id, restaurant_name: past.restaurant_name, items: past.items.length },
  }));
  const state = loadState();
  state.cart = { restaurant_id: null, lines: [], lastChanged: null };
  state.preview = null;
  saveState(state);
  let added = 0;
  for (const item of past.items) {
    const ok = yield* tool(ctx, "add_to_cart", { dish_id: item.dish_id, quantity: item.quantity, mode: "set" }, () =>
      cartAdd(item.dish_id, item.quantity, "set"),
    );
    if (ok) added++;
  }
  yield cartEvent();
  if (added > 0) yield* say(ctx, `Your usual is back in the cart. ${PREVIEW_QUESTION}`);
  else yield* say(ctx, "None of those dishes can be ordered right now. Try asking for something new.");
}

async function* two(ctx: Ctx): Gen {
  const { cart } = loadState();
  const line = cart.lines.find((l) => l.dish_id === cart.lastChanged) ?? cart.lines[cart.lines.length - 1];
  if (!line) return yield* fallback(ctx, "Your cart is empty right now.");
  const name = findDish(line.dish_id)?.name ?? "that dish";
  yield* say(ctx, `Making it two ${name}.`);
  const ok = yield* tool(ctx, "add_to_cart", { dish_id: line.dish_id, quantity: 2, mode: "set" }, () =>
    cartAdd(line.dish_id, 2, "set"),
  );
  yield cartEvent();
  if (ok) yield* say(ctx, PREVIEW_QUESTION);
}

const STATUS_PHRASE: Record<OrderView["status"], string> = {
  PLACED: "placed and waiting for the restaurant to accept it",
  ACCEPTED: "accepted by the restaurant",
  PREPARING: "being prepared",
  OUT_FOR_DELIVERY: "out for delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
};

/** Latest placed order that is not DELIVERED or CANCELLED (used for tracking). */
function latestNonTerminal<T extends { status: string; placed_at: string }>(orders: T[]): T | null {
  let best: T | null = null;
  for (const o of orders) {
    if (o.status === "DELIVERED" || o.status === "CANCELLED") continue;
    if (!best || Date.parse(o.placed_at) > Date.parse(best.placed_at)) best = o;
  }
  return best;
}

async function* track(ctx: Ctx): Gen {
  const now = Date.now();
  const latest = latestNonTerminal(loadState().orders.map((o) => deriveOrder(o, now)));
  if (!latest) return yield* say(ctx, "You have no order on the way right now.");
  yield* say(ctx, `Checking your order from ${latest.restaurant_name}.`);
  yield* tool(ctx, "get_order_status", { order_id: latest.order_id }, () => ({
    ok: true,
    result: { order_id: latest.order_id, status: latest.status },
  }));
  const fresh = loadState().orders.find((o) => o.order_id === latest.order_id);
  const order = fresh ? deriveOrder(fresh, Date.now()) : latest;
  yield { event: "order", data: order };
  yield* say(ctx, `Your order from ${order.restaurant_name} is ${STATUS_PHRASE[order.status]}.`);
}

const PREVIEW_TTL_MS = 5 * 60 * 1000;

export function placeOrder(): { order: OrderView } | null {
  const state = loadState();
  const cart = buildCartView(state);
  if (!cart.restaurant_id || cart.items.length === 0) return null;
  const nums = state.orders.map((o) => Number(/(\d+)$/.exec(o.order_id)?.[1] ?? 0));
  const stored: StoredOrder = {
    order_id: `ord_${Math.max(1000, ...nums) + 1}`,
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name ?? "",
    items: cart.items,
    total_inr: cart.total_inr,
    eta_min: cart.eta_min ?? 30,
    placed_at: new Date().toISOString(),
    cancelled_at: null,
    delivery_address: state.profile.address,
    person_id: state.profile.person_id ?? "me",
    ordered_for: state.profile.ordering_for ?? null,
  };
  state.orders.push(stored);
  state.cart = { restaurant_id: null, lines: [], lastChanged: null };
  state.preview = null;
  saveState(state);
  return { order: deriveOrder(stored, Date.now()) };
}

/** Previews the current cart and remembers it, or returns null when the cart is empty. */
export function makePreview(): PreviewOrder | null {
  const state = loadState();
  const cart = buildCartView(state);
  if (cart.items.length === 0) return null;
  const total = cart.total_inr;
  const next: PreviewOrder = {
    confirmation_id: `conf_${Date.now().toString(36)}`,
    expires_at: new Date(Date.now() + PREVIEW_TTL_MS).toISOString(),
    cart,
    total_inr: total,
    delivery_address: state.profile.address,
    ordering_for: state.profile.ordering_for ?? null,
    eta_min: cart.eta_min ?? 30,
    requires_extra_confirmation: total > HIGH_VALUE_INR,
    message: `Order from ${cart.restaurant_name ?? "the restaurant"} for ${formatINR(total)}.`,
  };
  state.preview = next;
  saveState(state);
  return next;
}

async function* place(ctx: Ctx): Gen {
  yield* say(ctx, "Placing your order.");
  const placed = placeOrder();
  if (!placed) return yield* fallback(ctx);
  yield cartEvent();
  yield { event: "order", data: placed.order };
  yield* say(ctx, `Done. Your order from ${placed.order.restaurant_name} is placed.`);
}

async function* confirm(ctx: Ctx, message: string): Gen {
  const state = loadState();
  const preview = state.preview;
  if (!preview) {
    const next = makePreview();
    if (!next) return yield* fallback(ctx, "Your cart is empty.");
    yield* say(ctx, "Here is your preview.");
    yield { event: "preview_ready", data: next };
    return;
  }
  if (Date.now() >= Date.parse(preview.expires_at)) {
    state.preview = null;
    saveState(state);
    return yield* say(ctx, "That preview expired. Say \u0027preview\u0027 for a fresh one.");
  }
  if (!preview.requires_extra_confirmation) return yield* place(ctx);
  const total = formatINR(preview.total_inr);
  const amount = parseAmount(message);
  if (amount === null) return yield* say(ctx, `This order is ${total}. Please confirm the exact amount.`);
  if (amount !== preview.total_inr) {
    return yield* say(ctx, `That doesn\u0027t match the order total of ${total}. Please confirm the exact amount.`);
  }
  yield* place(ctx);
}

const FLOWS: Partial<Record<Intent, (ctx: Ctx) => Gen>> = {
  spicy,
  peanut: async function* (ctx) {
    const dish = findDish(PEANUT_DISH_ID);
    const unsafe = !!dish && blockedReasons(dish, loadState().profile).some((r) => r.startsWith("ALLERGEN"));
    // Without a peanut allergy on the profile the rejection would be untrue.
    if (!unsafe) return yield* fallback(ctx);
    yield* peanut(ctx);
  },
  dinner,
  usual,
  two,
  track,
};

/** Runs the scripted reply for `message`. Excludes the `conversation` and `done` events. */
export async function* runChat(message: string, opts: { timing?: Partial<ChatTiming>; signal?: AbortSignal } = {}): Gen {
  const ctx: Ctx = { timing: { ...DEFAULT_TIMING, ...opts.timing }, signal: opts.signal, nextCall: 0, message, spoke: false };
  const flow = FLOWS[matchIntent(message)];
  const intent = matchIntent(message);
  if (intent === "confirm") return yield* confirm(ctx, message);
  yield* flow ? flow(ctx) : fallback(ctx);
}
