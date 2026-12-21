import { changedLines } from "@/lib/cartDiff";
import type { CartView } from "@/lib/api/types";

export interface CartState {
  view: CartView | null;
  loading: boolean;
  notice: string | null;
  changed: string[];
}

export const initialCartState: CartState = { view: null, loading: true, notice: null, changed: [] };

export type CartEditOutcome =
  | { ok: true; message: string; cart: CartView }
  | { ok: false; message: string };

/** A cart replaced by the server (stream event or initial load). */
export function applyCartView(prev: CartState, next: CartView): CartState {
  return { ...prev, view: next, loading: false, changed: changedLines(prev.view, next) };
}

/** Result of an editCart call. A failure keeps the previous cart and shows the error message. */
export function applyCartEdit(prev: CartState, outcome: CartEditOutcome): CartState {
  if (!outcome.ok) return { ...prev, notice: outcome.message };
  return { ...applyCartView(prev, outcome.cart), notice: outcome.message };
}
