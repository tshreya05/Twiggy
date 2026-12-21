import { describe, expect, it } from "vitest";
import type { MenuDish, RestaurantSummary } from "@/lib/api/types";
import { groupParts } from "@/lib/chat/group";
import type { Part } from "@/lib/chat/reducer";

const r = (id: string, name: string): RestaurantSummary =>
  ({
    restaurant_id: id,
    name,
    cuisine: "North Indian",
    city: "Pune",
    rating: 4,
    is_open: true,
    distance_km: 1,
    eta_min: 26,
    cheapest_dish_inr: 100,
    matching_dish_count: 3,
    description: "",
  }) as RestaurantSummary;

const d = (id: string, name = id): MenuDish =>
  ({
    dish_id: id,
    name,
    cuisine: "x",
    veg: true,
    jain_friendly: true,
    contains_egg: false,
    spice_level: 1,
    allergens: [],
    price_inr: 100,
    prep_time_min: 10,
    rating: 4,
    safe_for_user: true,
    blocked_reasons: [],
  }) as MenuDish;

const restaurants = (...rs: RestaurantSummary[]): Part => ({
  kind: "restaurants",
  restaurants: rs,
});
const dishes = (id: string, name: string, ds: MenuDish[]): Part => ({
  kind: "dishes",
  restaurant_id: id,
  restaurant_name: name,
  dishes: ds,
});

describe("groupParts: food sits with its restaurant", () => {
  it("puts a menu under the restaurant it belongs to", () => {
    const blocks = groupParts([
      restaurants(r("R089", "Spice Express 89"), r("R035", "Dosa Point 35")),
      dishes("R089", "Spice Express 89", [d("D1"), d("D2")]),
      { kind: "text", text: "Try the Medu Vada." },
    ]);
    expect(blocks.map((b) => b.kind)).toEqual(["restaurants", "text"]);
    const list = blocks[0] as Extract<
      (typeof blocks)[number],
      { kind: "restaurants" }
    >;
    expect(list.entries[0].dishes?.map((x) => x.dish_id)).toEqual(["D1", "D2"]);
    expect(list.entries[1].dishes).toBeNull();
  });

  it("gives a menu without a restaurant card its own heading block", () => {
    const blocks = groupParts([dishes("R089", "Spice Express 89", [d("D1")])]);
    expect(blocks).toEqual([
      {
        kind: "menu",
        restaurant_id: "R089",
        restaurant_name: "Spice Express 89",
        dishes: [d("D1")],
      },
    ]);
  });

  it("merges a second look at the same menu without repeating dishes", () => {
    const blocks = groupParts([
      restaurants(r("R089", "Spice Express 89")),
      dishes("R089", "Spice Express 89", [d("D1")]),
      dishes("R089", "Spice Express 89", [d("D1"), d("D3")]),
    ]);
    const list = blocks[0] as Extract<
      (typeof blocks)[number],
      { kind: "restaurants" }
    >;
    expect(list.entries[0].dishes?.map((x) => x.dish_id)).toEqual(["D1", "D3"]);
  });

  it("does not list a restaurant twice and drops empty menus and lists", () => {
    const blocks = groupParts([
      restaurants(r("R089", "Spice Express 89")),
      restaurants(
        r("R089", "Spice Express 89"),
        r("R017", "Masala Kitchen 17"),
      ),
      restaurants(r("R017", "Masala Kitchen 17")),
      dishes("R017", "Masala Kitchen 17", []),
    ]);
    expect(blocks).toHaveLength(2);
    const second = blocks[1] as Extract<
      (typeof blocks)[number],
      { kind: "restaurants" }
    >;
    expect(second.entries.map((e) => e.restaurant.restaurant_id)).toEqual([
      "R017",
    ]);
    expect(second.entries[0].dishes).toBeNull();
  });

  it("keeps previews, orders and text in their place", () => {
    const parts: Part[] = [
      { kind: "text", text: "a" },
      { kind: "order", order_id: "o1" },
      { kind: "text", text: "b" },
    ];
    expect(groupParts(parts)).toEqual(parts);
  });

  it("carries the search's total so the list can offer the rest", () => {
    const part: Part = {
      kind: "restaurants",
      restaurants: [
        r("R089", "Spice Express 89"),
        r("R017", "Masala Kitchen 17"),
      ],
      total: 11,
    };
    const [block] = groupParts([part]) as Extract<
      ReturnType<typeof groupParts>[number],
      { kind: "restaurants" }
    >[];
    expect([block.shown, block.total]).toEqual([2, 11]);
    const noTotal = groupParts([
      restaurants(r("R089", "Spice Express 89")),
    ])[0] as typeof block;
    expect([noTotal.shown, noTotal.total]).toEqual([1, 1]);
  });
});
