import { chatEvents } from "../chat/events";
import type {
  ApiClient, BrowseFilters, CartItemRequest, ChatEvent, MenuFilters, MenuResult, PlaceOrderRequest,
} from "./client";
import { parseSSE } from "../sse/parse";
import { abortableSleep, makePreview, placeOrder, runChat, type ChatTiming } from "./mock/chatScript";
import { toByteStream } from "./mock/encode";
import { ApiError, MESSAGES } from "./errors";
import { handleUnauthorized, tokenStore } from "./token";
import type { CartView, NewPerson, OrderView, PersonSummary, PreviewOrder, Profile, RestaurantSummary } from "./types";
import { MAX_QUANTITY, buildCartView, blockedReasons, deriveOrder, findDish, findRestaurant, restaurantSummary, toMenuDish } from "./mock/rules";
import { DEMO_PROFILE, DISHES, RESTAURANTS, type MockState } from "./mock/seed";
import { clearMockSession, delay, loadState, saveState } from "./mock/store";

const ORDER_POLL_MS = 500;
export { MAX_QUANTITY };

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function fail(status: number, code: string, message: string): never {
  throw new ApiError("http", message, status, code);
}

/** Every method except login and signup needs a token. A missing one triggers the 401 handler. */
function requireToken(): void {
  if (!tokenStore.get()) {
    handleUnauthorized();
    throw new ApiError("unauthorized", MESSAGES.unauthorized, 401);
  }
}

function checkPassword(password: string): void {
  if (password.length < 6) fail(400, "INVALID_CREDENTIALS", "Passwords are at least 6 characters.");
}

function tokenFor(email: string): string {
  return `mock.${btoa(unescape(encodeURIComponent(email)))}`;
}

export class MockApi implements ApiClient {
  signOut(): void {
    clearMockSession();
  }

  /** `timing` lets tests shorten or skip chat delays. Defaults follow the spec. */
  constructor(private readonly timing: Partial<ChatTiming> = {}) {}
  async signup(body: { email: string; password: string; name: string }): Promise<{ token: string }> {
    await delay();
    checkPassword(body.password);
    const name = body.name.trim();
    if (!name) fail(400, "INVALID_NAME", "Please tell us your name.");
    const state = loadState();
    state.users[body.email] = { name, password_len: body.password.length };
    state.profile = { ...clone(DEMO_PROFILE), name, email: body.email };
    saveState(state);
    return { token: tokenFor(body.email) };
  }

  async login(body: { email: string; password: string }): Promise<{ token: string }> {
    await delay();
    checkPassword(body.password);
    const state = loadState();
    state.profile = { ...state.profile, email: body.email };
    saveState(state);
    return { token: tokenFor(body.email) };
  }

  async getMe(): Promise<Profile> {
    requireToken();
    await delay();
    return clone(loadState().profile);
  }

  async updateMe(profile: Profile): Promise<Profile> {
    requireToken();
    await delay();
    const state = loadState();
    const { person_id, ordering_for } = state.profile;
    state.profile = { ...clone(profile), person_id, ordering_for };
    saveState(state);
    return clone(state.profile);
  }

  /** Everyone's saved profile, with the latest edits to the one in use. */
  private people(state: MockState): Profile[] {
    const now = { ...state.profile, person_id: state.profile.person_id ?? "me" };
    return (state.people ?? [now]).map((p) => (p.person_id === now.person_id ? now : p));
  }

  private use(state: MockState, people: Profile[], personId: string): Profile {
    const next = people.find((p) => p.person_id === personId) ?? fail(404, "NOT_FOUND", "We couldn't find that person.");
    if (personId !== (state.profile.person_id ?? "me")) {
      state.cart = { restaurant_id: null, lines: [], lastChanged: null };
      state.preview = null;
    }
    state.people = people;
    state.profile = next;
    saveState(state);
    return clone(next);
  }

  async listPeople(): Promise<PersonSummary[]> {
    requireToken();
    await delay();
    const state = loadState();
    const active = state.profile.person_id ?? "me";
    return this.people(state).map((p) => ({
      person_id: p.person_id ?? "me", name: p.ordering_for ?? "Me", city: p.city, is_active: p.person_id === active,
    }));
  }

  async addPerson({ name, ...details }: NewPerson): Promise<Profile> {
    requireToken();
    await delay();
    const state = loadState();
    const people = this.people(state);
    if (people.some((p) => p.ordering_for?.toLowerCase() === name.toLowerCase())) {
      fail(409, "NAME_TAKEN", `You already have a profile for ${name}. Switch to it instead.`);
    }
    const id = `p_${Date.now().toString(36)}`;
    const { name: owner, email } = state.profile;
    return this.use(state, [...people, { name: owner, email, ...details, person_id: id, ordering_for: name }], id);
  }

  async selectPerson(personId: string): Promise<Profile> {
    requireToken();
    await delay();
    const state = loadState();
    return this.use(state, this.people(state), personId);
  }

  async removePerson(personId: string): Promise<Profile> {
    requireToken();
    await delay();
    if (personId === "me") fail(422, "CANNOT_REMOVE", "This is your own profile, so it can't be removed.");
    const state = loadState();
    const active = state.profile.person_id ?? "me";
    return this.use(state, this.people(state).filter((p) => p.person_id !== personId), personId === active ? "me" : active);
  }

  async searchRestaurants(f: BrowseFilters): Promise<{ restaurants: RestaurantSummary[]; total_matches: number }> {
    requireToken();
    await delay();
    const { profile } = loadState();
    const q = f.query?.trim().toLowerCase() ?? "";
    const restaurants = RESTAURANTS.flatMap((r) => {
      if (f.cuisine && r.cuisine !== f.cuisine) return [];
      if (f.min_rating !== undefined && r.rating < f.min_rating) return [];
      if (f.max_eta_min !== undefined && r.eta_min > f.max_eta_min) return [];
      const nameHit = `${r.name} ${r.cuisine}`.toLowerCase().includes(q);
      const dishes = this.safeDishes(r.restaurant_id, { ...f, dish_query: nameHit ? "" : q }).safe;
      if (dishes.length === 0) return [];
      return [{
        ...restaurantSummary(r, profile),
        cheapest_dish_inr: Math.min(...dishes.map((d) => d.price_inr)), matching_dish_count: dishes.length,
      }];
    }).sort((a, b) => Number(b.is_open) - Number(a.is_open) || a.eta_min - b.eta_min);
    return { restaurants, total_matches: restaurants.length };
  }

  async getMenu(restaurantId: string, f: MenuFilters): Promise<MenuResult> {
    requireToken();
    await delay();
    const r = findRestaurant(restaurantId);
    if (!r) fail(404, "NOT_FOUND", "We couldn't find that restaurant.");
    const { safe, hidden } = this.safeDishes(restaurantId, f);
    return { restaurant_id: r.restaurant_id, restaurant_name: r.name, dishes: safe, hidden_unsafe_count: hidden };
  }

  private safeDishes(restaurantId: string, f: MenuFilters) {
    const { profile } = loadState();
    const q = f.dish_query?.toLowerCase() ?? "";
    const all = DISHES.filter(
      (d) =>
        d.restaurant_id === restaurantId && `${d.name} ${d.cuisine}`.toLowerCase().includes(q) &&
        d.price_inr <= (f.max_price ?? Infinity) && d.spice_level >= (f.min_spice ?? 0),
    ).map((d) => toMenuDish(d, profile));
    const safe = all.filter((d) => d.safe_for_user);
    return { safe, hidden: all.length - safe.length };
  }

  async getCart(): Promise<CartView> {
    requireToken();
    await delay();
    return buildCartView(loadState());
  }

  async updateCartItem(body: CartItemRequest): Promise<{ message: string; cart: CartView }> {
    requireToken();
    await delay();
    const state = loadState();
    const dish = findDish(body.dish_id);
    if (!dish) fail(404, "NOT_FOUND", "We couldn't find that dish.");

    // As on the server: the old cart goes only if the new dish is accepted (nothing is saved on a failure).
    if (body.clear_cart_first) state.cart = { restaurant_id: null, lines: [], lastChanged: null };
    const lines = state.cart.lines;
    const existing = lines.find((l) => l.dish_id === dish.dish_id);
    const target = body.mode === "set" ? body.quantity : (existing?.quantity ?? 0) + body.quantity;

    let message: string;
    if (body.mode === "set" && body.quantity <= 0) {
      if (!existing) fail(404, "NOT_FOUND", "That dish is not in your cart.");
      state.cart.lines = lines.filter((l) => l.dish_id !== dish.dish_id);
      if (state.cart.lines.length === 0) state.cart.restaurant_id = null;
      message = `Removed ${dish.name} from your cart.`;
    } else {
      const reasons = blockedReasons(dish, state.profile);
      if (reasons.length > 0) {
        const code = reasons[0].startsWith("ALLERGEN") ? "ALLERGEN" : "DIET";
        fail(422, code, reasons[0].replace(/^[A-Z]+: /, ""));
      }
      const restaurant = findRestaurant(dish.restaurant_id);
      if (restaurant && !restaurant.is_open) {
        fail(422, "CLOSED_RESTAURANT", `${restaurant.name} is closed right now.`);
      }
      if (state.cart.restaurant_id && state.cart.restaurant_id !== dish.restaurant_id && lines.length > 0) {
        fail(409, "DIFFERENT_RESTAURANT", "Your cart has dishes from another restaurant. Clear it first to order from here.");
      }
      if (target > MAX_QUANTITY) fail(422, "QUANTITY_LIMIT", "That's more than we can send in one order.");
      if (target <= 0) fail(422, "INVALID_QUANTITY", "Quantity must be at least 1.");

      state.cart.restaurant_id = dish.restaurant_id;
      if (existing) existing.quantity = target;
      else lines.push({ dish_id: dish.dish_id, quantity: target });
      message = `${dish.name} is in your cart (${target}).`;
    }

    state.cart.lastChanged = dish.dish_id;
    state.preview = null;
    saveState(state);
    return { message, cart: buildCartView(state) };
  }

  async previewOrder(): Promise<PreviewOrder> {
    requireToken();
    await delay();
    const view = buildCartView(loadState());
    const blocking = view.violations.find((v) => v.kind !== "budget" && v.kind !== "high_value");
    if (blocking) fail(422, "CART_INVALID", blocking.message);
    return makePreview() ?? fail(422, "EMPTY_CART", "The cart is empty. Add a dish first.");
  }

  async placeOrder(body: PlaceOrderRequest): Promise<{ message: string; order: OrderView }> {
    requireToken();
    await delay();
    const preview = loadState().preview; // cleared by every cart change
    if (!preview || preview.confirmation_id !== body.confirmation_id) {
      fail(409, "CART_CHANGED", "The cart changed after the preview.");
    }
    if (Date.now() >= Date.parse(preview.expires_at)) fail(410, "CONFIRMATION_EXPIRED", "That confirmation expired.");
    if (preview.requires_extra_confirmation && body.confirmed_total_inr !== preview.total_inr) {
      fail(422, "AMOUNT_NOT_CONFIRMED", "The amount must be confirmed first.");
    }
    const placed = placeOrder() ?? fail(422, "EMPTY_CART", "The cart is empty. Add a dish first.");
    return { message: `Order placed with ${placed.order.restaurant_name}.`, order: placed.order };
  }

  async listOrders(): Promise<OrderView[]> {
    requireToken();
    await delay();
    const now = Date.now();
    return loadState()
      .orders.map((o) => deriveOrder(o, now))
      .sort((a, b) => b.placed_at.localeCompare(a.placed_at));
  }

  async getOrder(id: string): Promise<OrderView> {
    requireToken();
    await delay();
    const stored = loadState().orders.find((o) => o.order_id === id);
    if (!stored) fail(404, "NOT_FOUND", "We couldn't find that order.");
    return deriveOrder(stored, Date.now());
  }

  async cancelOrder(id: string): Promise<{ message: string; order: OrderView }> {
    requireToken();
    await delay();
    const state: MockState = loadState();
    const stored = state.orders.find((o) => o.order_id === id);
    if (!stored) fail(404, "NOT_FOUND", "We couldn't find that order.");
    const now = Date.now();
    if (!deriveOrder(stored, now).cancellable) {
      fail(409, "NOT_CANCELLABLE", "This order can no longer be cancelled.");
    }
    stored.cancelled_at = new Date(now).toISOString();
    saveState(state);
    return { message: "Your order has been cancelled.", order: deriveOrder(stored, now) };
  }

  async *followOrder(id: string, signal: AbortSignal): AsyncGenerator<OrderView> {
    requireToken();
    if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    const find = () => loadState().orders.find((o) => o.order_id === id);
    if (!find()) fail(404, "NOT_FOUND", "We couldn't find that order.");
    async function* script(): AsyncGenerator<{ event: string; data: unknown }> {
      let last: OrderView["status"] | null = null;
      try {
        for (;;) {
          const stored = find();
          if (!stored) return;
          const view = deriveOrder(stored, Date.now());
          if (view.status !== last) {
            last = view.status;
            yield { event: "order", data: view };
          }
          if (view.status === "DELIVERED" || view.status === "CANCELLED") return;
          await abortableSleep(ORDER_POLL_MS, signal);
        }
      } catch (err) {
        if (signal.aborted) return;
        throw err;
      }
    }
    for await (const msg of parseSSE(toByteStream(script()), signal)) {
      let data: unknown;
      try {
        data = JSON.parse(msg.data);
      } catch {
        continue;
      }
      yield data as OrderView;
    }
    if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
  }
  async voiceEnabled(): Promise<boolean> {
    return false; // needs the server's speech service
  }
  async transcribe(): Promise<string> {
    fail(503, "VOICE_UNAVAILABLE", "Voice needs the real server.");
  }
  async speakReply(): Promise<string> {
    fail(503, "VOICE_UNAVAILABLE", "Voice needs the real server.");
  }
  async *chat(body: { conversation_id: string | null; message: string }, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    requireToken();
    if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    const state = loadState();
    const conversationId = body.conversation_id ?? state.conversation_id ?? `c_${Date.now().toString(36)}`;
    state.conversation_id = conversationId;
    saveState(state);
    const timing = this.timing;
    async function* script(): AsyncGenerator<ChatEvent> {
      yield { event: "conversation", data: { conversation_id: conversationId } };
      try {
        yield* runChat(body.message, { timing, signal });
      } catch (err) {
        if (signal.aborted) return;
        console.warn("mock chat failed", err);
        yield { event: "error", data: { message: MESSAGES.generic } };
      }
      yield { event: "done", data: {} };
    }
    // Round-trip through real SSE bytes so the mock exercises the production parser.
    yield* chatEvents(toByteStream(script()), signal);
    if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
  }
}
