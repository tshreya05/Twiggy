import { formatINR } from "./format";
import type { CartView, Diet, Profile } from "./api/types";

const DIET_LABEL: Record<Diet, string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};

/** "Veg | no peanut, dairy | Rs 500 | Pune", joined by a middle dot (allergen part omitted when none). */
export function profileSummary(p: Profile): string {
  const parts = [
    DIET_LABEL[p.diet] ?? "",
    p.allergens.length > 0 ? `no ${p.allergens.join(", ")}` : "",
    formatINR(p.default_budget_inr),
    p.city,
  ];
  return parts.filter((s) => s.length > 0).join(" \u00B7 ");
}

/** "Cart | Rs 410 | 2 items" or "Cart | empty", joined by a middle dot. */
export function cartSummary(c: CartView | null): string {
  const q = c ? c.items.reduce((sum, l) => sum + l.quantity, 0) : 0;
  if (!c || q === 0) return "Cart \u00B7 empty";
  return `Cart \u00B7 ${formatINR(c.total_inr)} \u00B7 ${q} ${q === 1 ? "item" : "items"}`;
}
