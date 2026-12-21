import type { MenuDish, RestaurantSummary } from "@/lib/api/types";
import type { Part } from "@/lib/chat/reducer";

/** A restaurant row, with its menu when Genie opened it in the same reply. */
export type RestaurantEntry = { restaurant: RestaurantSummary; dishes: MenuDish[] | null };

export type Block =
  | Exclude<Part, { kind: "restaurants" } | { kind: "dishes" }>
  | { kind: "restaurants"; entries: RestaurantEntry[]; total: number; shown: number }
  | { kind: "menu"; restaurant_id: string; restaurant_name: string; dishes: MenuDish[] };

function mergeDishes(current: MenuDish[] | null, next: MenuDish[]): MenuDish[] {
  if (!current) return next;
  const seen = new Set(current.map((d) => d.dish_id));
  return [...current, ...next.filter((d) => !seen.has(d.dish_id))];
}

/**
 * Arrange one Genie reply so food sits with its restaurant:
 * - a menu for a restaurant already listed in this reply goes under that restaurant's row;
 * - any other menu becomes its own block, headed by the restaurant's name;
 * - a restaurant listed again by a later search is not repeated;
 * - text, previews and orders keep their place.
 */
export function groupParts(parts: Part[]): Block[] {
  const blocks: Block[] = [];
  const entryById = new Map<string, RestaurantEntry>();
  const menuById = new Map<string, Extract<Block, { kind: "menu" }>>();

  for (const part of parts) {
    if (part.kind === "restaurants") {
      const entries: RestaurantEntry[] = [];
      for (const r of part.restaurants) {
        if (entryById.has(r.restaurant_id) || menuById.has(r.restaurant_id)) continue;
        const entry: RestaurantEntry = { restaurant: r, dishes: null };
        entryById.set(r.restaurant_id, entry);
        entries.push(entry);
      }
      if (entries.length > 0) {
        // total: how many matched the search; shown: how many it returned (before de-duplication).
        const shown = part.restaurants.length;
        blocks.push({ kind: "restaurants", entries, total: Math.max(part.total ?? shown, shown), shown });
      }
    } else if (part.kind === "dishes") {
      if (part.dishes.length === 0) continue;
      const entry = entryById.get(part.restaurant_id);
      const menu = menuById.get(part.restaurant_id);
      if (entry) {
        entry.dishes = mergeDishes(entry.dishes, part.dishes);
      } else if (menu) {
        menu.dishes = mergeDishes(menu.dishes, part.dishes);
      } else {
        const block = {
          kind: "menu" as const,
          restaurant_id: part.restaurant_id,
          restaurant_name: part.restaurant_name,
          dishes: part.dishes,
        };
        menuById.set(part.restaurant_id, block);
        blocks.push(block);
      }
    } else {
      blocks.push(part);
    }
  }
  return blocks;
}
