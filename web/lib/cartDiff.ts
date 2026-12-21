import type { CartView } from "@/lib/api/types";

/** Dish ids whose line is new in `next` or whose quantity differs from `prev`. */
export function changedLines(prev: CartView | null, next: CartView): string[] {
  const before = new Map<string, number>();
  for (const l of prev?.items ?? []) before.set(l.dish_id, l.quantity);
  const out: string[] = [];
  for (const l of next.items) {
    if (before.get(l.dish_id) !== l.quantity) out.push(l.dish_id);
  }
  return out;
}
