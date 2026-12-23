import { chatEvents } from "../chat/events";
import type {
  ApiClient, BrowseFilters, CartItemRequest, ChatEvent, MenuFilters, MenuResult, PlaceOrderRequest,
} from "./client";
import { parseSSE } from "../sse/parse";
import { ApiError, MESSAGES } from "./errors";
import { handleUnauthorized, tokenStore } from "./token";
import type { CartView, NewPerson, OrderView, PersonSummary, PreviewOrder, Profile, RestaurantSummary } from "./types";

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
}

function isAbort(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: string }).name === "AbortError";
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/** Maps a non-2xx response to an ApiError. Calls handleUnauthorized on 401. */
async function toApiError(res: Response): Promise<ApiError> {
  if (res.status === 401) {
    // A wrong email or password is also a 401, but no session ended: show the server's message.
    const body = (await readJson(res)) as { error?: unknown; message?: unknown } | undefined;
    if (body?.error === "INVALID_CREDENTIALS" && typeof body.message === "string") {
      return new ApiError("http", body.message, 401, body.error);
    }
    handleUnauthorized();
    return new ApiError("unauthorized", MESSAGES.unauthorized, 401);
  }
  if (res.status >= 500) {
    return new ApiError("http", MESSAGES.server, res.status);
  }
  const body = (await readJson(res)) as { error?: unknown; message?: unknown } | undefined;
  const message = typeof body?.message === "string" && body.message ? body.message : MESSAGES.generic;
  const code = typeof body?.error === "string" ? body.error : undefined;
  return new ApiError("http", message, res.status, code);
}

export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError("network", MESSAGES.network);
  }
  const raw = body instanceof Blob;
  const headers: Record<string, string> = { "Content-Type": raw ? body.type : "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (isAbort(err)) throw new ApiError("aborted", MESSAGES.aborted);
    throw new ApiError("network", MESSAGES.network);
  }

  if (!res.ok) throw await toApiError(res);

  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError("protocol", MESSAGES.generic, res.status);
  }
}

/** "?a=1&b=x" from the filters that are set, or "". */
function queryString(filters: object): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s && `?${s}`;
}

export class HttpApi implements ApiClient {
  signOut(): void {
    /* The server holds no session we need to drop; the token is cleared by the caller. */
  }

  signup(body: { email: string; password: string; name: string }) {
    return request<{ token: string }>("POST", "/api/auth/signup", body);
  }
  login(body: { email: string; password: string }) {
    return request<{ token: string }>("POST", "/api/auth/login", body);
  }
  getMe() {
    return request<Profile>("GET", "/api/me");
  }
  updateMe(profile: Profile) {
    return request<Profile>("PUT", "/api/me", profile);
  }
  listPeople() {
    return request<PersonSummary[]>("GET", "/api/people");
  }
  addPerson(person: NewPerson) {
    return request<Profile>("POST", "/api/people", person);
  }
  selectPerson(personId: string) {
    return request<Profile>("POST", `/api/people/${encodeURIComponent(personId)}/select`);
  }
  removePerson(personId: string) {
    return request<Profile>("DELETE", `/api/people/${encodeURIComponent(personId)}`);
  }
  searchRestaurants(filters: BrowseFilters) {
    return request<{ restaurants: RestaurantSummary[]; total_matches: number }>("GET", `/api/restaurants${queryString(filters)}`);
  }
  getMenu(restaurantId: string, filters: MenuFilters) {
    return request<MenuResult>("GET", `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${queryString(filters)}`);
  }
  getCart() {
    return request<CartView>("GET", "/api/cart");
  }
  updateCartItem(body: CartItemRequest) {
    return request<{ message: string; cart: CartView }>("POST", "/api/cart/items", body);
  }
  previewOrder() {
    return request<PreviewOrder>("POST", "/api/orders/preview");
  }
  placeOrder(body: PlaceOrderRequest) {
    return request<{ message: string; order: OrderView }>("POST", "/api/orders", body);
  }
  listOrders() {
    return request<OrderView[]>("GET", "/api/orders");
  }
  getOrder(id: string) {
    return request<OrderView>("GET", `/api/orders/${encodeURIComponent(id)}`);
  }
  cancelOrder(id: string) {
    return request<{ message: string; order: OrderView }>("POST", `/api/orders/${encodeURIComponent(id)}/cancel`);
  }
  followOrder(id: string, signal: AbortSignal): AsyncGenerator<OrderView> {
    return orderStream(id, signal);
  }
  async voiceEnabled() {
    return (await request<{ enabled: boolean }>("GET", "/api/voice")).enabled;
  }
  async transcribe(clip: Blob) {
    return (await request<{ text: string }>("POST", "/api/voice/transcribe", clip)).text;
  }
  async speakReply(conversationId: string) {
    const body = { conversation_id: conversationId };
    return `data:audio/mpeg;base64,${(await request<{ audio: string }>("POST", "/api/voice/speak", body)).audio}`;
  }
  chat(body: { conversation_id: string | null; message: string }, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    return chatStream(body, signal);
  }
}

function isOrderView(v: unknown): v is OrderView {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const o = v as { order_id?: unknown; status?: unknown };
  return typeof o.order_id === "string" && typeof o.status === "string";
}

async function* orderStream(id: string, signal: AbortSignal): AsyncGenerator<OrderView> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError("network", MESSAGES.network);
  }
  const headers: Record<string, string> = { Accept: "text/event-stream" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/api/orders/${encodeURIComponent(id)}/events`, { method: "GET", headers, signal });
  } catch (err) {
    if (isAbort(err) || signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    throw new ApiError("network", MESSAGES.network);
  }
  if (!res.ok) throw await toApiError(res);
  if (!res.body) throw new ApiError("protocol", MESSAGES.generic, res.status);

  try {
    for await (const msg of parseSSE(res.body, signal)) {
      let data: unknown;
      try {
        data = JSON.parse(msg.data);
      } catch {
        continue;
      }
      if (!isOrderView(data)) continue;
      yield data;
      if (data.status === "DELIVERED" || data.status === "CANCELLED") return;
    }
  } catch (err) {
    if (isAbort(err) || signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    if (err instanceof ApiError) throw err;
    throw new ApiError("network", MESSAGES.network);
  }
  if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
}

async function* chatStream(
  body: { conversation_id: string | null; message: string },
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError("network", MESSAGES.network);
  }
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "text/event-stream" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/api/chat`, { method: "POST", headers, body: JSON.stringify(body), signal });
  } catch (err) {
    if (isAbort(err) || signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    throw new ApiError("network", MESSAGES.network);
  }
  if (!res.ok) throw await toApiError(res);
  if (!res.body) throw new ApiError("protocol", MESSAGES.generic, res.status);

  try {
    yield* chatEvents(res.body, signal);
  } catch (err) {
    if (isAbort(err) || signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
    if (err instanceof ApiError) throw err;
    throw new ApiError("network", MESSAGES.network);
  }
  if (signal.aborted) throw new ApiError("aborted", MESSAGES.aborted);
}
