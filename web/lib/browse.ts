import type { BrowseFilters } from "./api/client";
import type { MenuDish } from "./api/types";

/** The eight cuisines in the dataset. */
export const CUISINES = [
  "Biryani", "Chinese", "Desserts", "Healthy", "North Indian", "Seafood", "South Indian", "Street Food",
] as const;

export interface Quick {
  label: string;
  filter: BrowseFilters;
}
export const QUICK: readonly Quick[] = [
  { label: "Under ₹300", filter: { max_price: 300 } },
  { label: "Within 30 min", filter: { max_eta_min: 30 } },
  { label: "Rated 4+", filter: { min_rating: 4 } },
  { label: "Spicy", filter: { min_spice: 3 } },
];

export function browseFilters(query: string, cuisine: string | null, quick: readonly string[]): BrowseFilters {
  const q = query.trim();
  return Object.assign(
    {},
    q && { query: q },
    cuisine && { cuisine },
    ...QUICK.filter((x) => quick.includes(x.label)).map((x) => x.filter),
  ) as BrowseFilters;
}

/** Every dish, none left out: what was searched for first, then the rest, then what the user can't have. */
export function menuOrder(dishes: MenuDish[], f: BrowseFilters, r: { name: string; cuisine?: string }): MenuDish[] {
  const q = f.query?.toLowerCase() ?? "";
  const anyDish = `${r.name}\n${r.cuisine ?? ""}`.toLowerCase().includes(q); // the restaurant itself matched
  const searched = (d: MenuDish) =>
    (anyDish || `${d.name} ${d.cuisine}`.toLowerCase().includes(q)) &&
    d.price_inr <= (f.max_price ?? Infinity) && d.spice_level >= (f.min_spice ?? 0);
  const rank = (d: MenuDish) => (!d.safe_for_user ? 2 : searched(d) ? 0 : 1);
  return [...dishes].sort((a, b) => rank(a) - rank(b)); // stable: otherwise in menu order
}
