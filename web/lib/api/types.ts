export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type OrderStatus = "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";

export interface Profile {
  name: string | null; email: string | null; city: string; address: string | null;
  diet: Diet; allergens: string[]; default_budget_inr: number;
  /** "me" (the account holder) or the saved person being ordered for, whose details these are. */
  person_id?: string;
  /** Their name; null for the account holder. */
  ordering_for?: string | null;
}

export interface PersonSummary { person_id: string; name: string; city: string; is_active: boolean }

export interface NewPerson {
  name: string; city: string; address: string; diet: Diet; allergens: string[]; default_budget_inr: number;
}

export interface Violation {
  kind: "allergen" | "diet" | "budget" | "closed_restaurant" | "high_value";
  message: string; dish_id: string | null;
}

export interface RestaurantSummary {
  restaurant_id: string; name: string; cuisine: string; city: string; rating: number;
  is_open: boolean; open_hours?: string; price_band?: number;
  distance_km: number; eta_min: number; cheapest_dish_inr: number | null;
  matching_dish_count: number;
  description: string; // UNTRUSTED restaurant text: render as plain text only, never as HTML/markdown
}

export interface MenuDish {
  dish_id: string; name: string; cuisine: string; veg_type?: "veg" | "egg" | "nonveg"; veg: boolean; jain_friendly: boolean;
  contains_egg: boolean; spice_level: number; allergens: string[]; price_inr: number;
  prep_time_min: number; rating: number; safe_for_user: boolean; blocked_reasons: string[];
}

export interface CartLine { dish_id: string; name: string; quantity: number; unit_price_inr: number; line_total_inr: number; }

export interface CartView {
  restaurant_id: string | null; restaurant_name: string | null; items: CartLine[];
  total_inr: number; budget_inr: number; eta_min: number | null; valid: boolean; violations: Violation[];
}

export interface PreviewOrder {
  confirmation_id: string; expires_at: string; cart: CartView; total_inr: number;
  delivery_address: string | null; eta_min: number; requires_extra_confirmation: boolean; message: string;
  ordering_for?: string | null;
}

export interface OrderView {
  order_id: string; status: OrderStatus; restaurant_id: string; restaurant_name: string;
  items: CartLine[]; total_inr: number; eta_min: number; placed_at: string;
  history: { status: OrderStatus; at: string }[]; cancellable: boolean;
  delivery_address?: string | null;
  /** Who it was for: "me" or a saved person, and their name (null for the account holder). */
  person_id?: string; ordered_for?: string | null;
}
