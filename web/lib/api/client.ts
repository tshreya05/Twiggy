import type { CartView, NewPerson, OrderView, PersonSummary, PreviewOrder, Profile, RestaurantSummary, MenuDish } from "./types";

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

export interface CartItemRequest { dish_id: string; quantity: number; mode: "increment" | "set"; clear_cart_first?: boolean }

/** Filters for browsing. Only restaurants in the user's own city are ever returned. */
export interface BrowseFilters {
  query?: string; cuisine?: string; max_price?: number; min_spice?: number; min_rating?: number; max_eta_min?: number;
}
export interface MenuResult { restaurant_id: string; restaurant_name: string; dishes: MenuDish[]; hidden_unsafe_count: number }

export interface PlaceOrderRequest { confirmation_id: string; confirmed_total_inr: number | null }

export interface ApiClient {
  /** Drops client-side session data after the token is cleared. Mock mode forgets the signed-in user. */
  signOut(): void;
  signup(body: { email: string; password: string; name: string }): Promise<{ token: string }>;
  login(body: { email: string; password: string }): Promise<{ token: string }>;
  getMe(): Promise<Profile>;
  updateMe(profile: Profile): Promise<Profile>;
  /** Everyone this account orders for, the account holder first. */
  listPeople(): Promise<PersonSummary[]>;
  /** These three return the profile now in use. Changing person empties the cart. */
  addPerson(person: NewPerson): Promise<Profile>;
  selectPerson(personId: string): Promise<Profile>;
  removePerson(personId: string): Promise<Profile>;
  /** `matching_dish_count` counts what the user can have; it is 0 when nothing that matches suits them. */
  searchRestaurants(filters: BrowseFilters): Promise<{ restaurants: RestaurantSummary[]; total_matches: number }>;
  /** Every dish on the menu. Those the user can't have are marked `safe_for_user: false`, with the reasons. */
  getMenu(restaurantId: string): Promise<MenuResult>;
  getCart(): Promise<CartView>;
  updateCartItem(body: CartItemRequest): Promise<{ message: string; cart: CartView }>;
  /** Checks the cart and returns what would be ordered. Places nothing. */
  previewOrder(): Promise<PreviewOrder>;
  /** `confirmed_total_inr` is the amount the user ticked; the server compares it with the preview. */
  placeOrder(body: PlaceOrderRequest): Promise<{ message: string; order: OrderView }>;
  listOrders(): Promise<OrderView[]>;
  getOrder(id: string): Promise<OrderView>;
  cancelOrder(id: string): Promise<{ message: string; order: OrderView }>;
  followOrder(id: string, signal: AbortSignal): AsyncIterable<OrderView>;
  /** Whether the server can turn speech into text. */
  voiceEnabled(): Promise<boolean>;
  transcribe(clip: Blob): Promise<string>;
  /** Genie's latest reply in this conversation, read aloud: an audio URL. */
  speakReply(conversationId: string): Promise<string>;
  chat(body: { conversation_id: string | null; message: string }, signal: AbortSignal): AsyncIterable<ChatEvent>;
}
