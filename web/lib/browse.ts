import type { BrowseFilters, MenuFilters } from "./api/client";
import type { RestaurantSummary } from "./api/types";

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

/** The menu shows what the search counted: every dish if the restaurant itself matched, otherwise the matching dishes. */
export function menuFilters(f: BrowseFilters, r: RestaurantSummary): MenuFilters {
  const q = f.query?.toLowerCase();
  const restaurantMatched = !q || r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q);
  return { max_price: f.max_price, min_spice: f.min_spice, dish_query: restaurantMatched ? undefined : f.query };
}
