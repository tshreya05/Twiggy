import type { CartView, OrderView, PreviewOrder, Profile, RestaurantSummary, MenuDish } from "./types";

export type ChatEvent =
  | { event: "conversation"; data: { conversation_id: string } }
  | { event: "text_delta"; data: { text: string } }
  | { event: "tool_start"; data: { call_id: string; name: string; args: unknown } }
  | { event: "tool_end"; data: { call_id: string; ok: boolean; duration_ms: number; result?: unknown; error?: string } }
  | { event: "restaurants"; data: { restaurants: RestaurantSummary[]; total?: number } }
  | { event: "dishes"; data: { restaurant_id: string; restaurant_name: string; dishes: MenuDish[] } }
  | { event: "cart"; data: CartView }
  | { event: "preview_ready"; data: PreviewOrder }
  | { event: "order"; data: OrderView }
  | { event: "error"; data: { message: string } }
  | { event: "done"; data: { usage?: { model_calls: number; tool_calls: number; input_tokens: number; output_tokens: number } } };

export interface CartItemRequest { dish_id: string; quantity: number; mode: "increment" | "set" }

export interface ApiClient {
  /** Drops client-side session data after the token is cleared. Mock mode forgets the signed-in user. */
  signOut(): void;
  signup(body: { email: string; password: string; name: string }): Promise<{ token: string }>;
  login(body: { email: string; password: string }): Promise<{ token: string }>;
  getMe(): Promise<Profile>;
  updateMe(profile: Profile): Promise<Profile>;
  getCart(): Promise<CartView>;
  updateCartItem(body: CartItemRequest): Promise<{ message: string; cart: CartView }>;
  listOrders(): Promise<OrderView[]>;
  getOrder(id: string): Promise<OrderView>;
  cancelOrder(id: string): Promise<{ message: string; order: OrderView }>;
  followOrder(id: string, signal: AbortSignal): AsyncIterable<OrderView>;
  chat(body: { conversation_id: string | null; message: string }, signal: AbortSignal): AsyncIterable<ChatEvent>;
}
