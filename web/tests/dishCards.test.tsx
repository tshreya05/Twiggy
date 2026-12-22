import { readFileSync, readdirSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuDish } from "@/lib/api/types";
import { parseCredits } from "@/lib/credits";
import { PHOTO_FOODS, PHOTO_SLUGS, dishPhoto, dishSlug, splitDishName } from "@/lib/dishPhoto";

const editCart = vi.fn(async () => {});
vi.mock("@/lib/state/GenieProvider", () => ({
  useGenie: () => ({ editCart, cart: { notice: "Added to your cart." } }),
}));

import { DishCards } from "@/components/blocks/DishCards";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dish = (over: Partial<MenuDish> = {}): MenuDish => ({
  dish_id: "D1", name: "Zzz Unknown Dish (Large)", cuisine: "North Indian", veg: true, jain_friendly: false,
  contains_egg: false, spice_level: 2, allergens: ["dairy", "gluten"], price_inr: 272, prep_time_min: 10,
  rating: 4, safe_for_user: true, blocked_reasons: [], ...over,
});

let root: Root;
let host: HTMLElement;
const render = (dishes: MenuDish[]) => act(() => root.render(<DishCards dishes={dishes} label="Spice Express 89 menu" />));

beforeEach(() => {
  editCart.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("dishSlug", () => {
  it("drops every parenthesised part, lowercases and hyphenates", () => {
    expect(dishSlug("Masala Dosa (Large)")).toBe("masala-dosa");
    expect(dishSlug("Masala Dosa (Combo)")).toBe("masala-dosa");
    expect(dishSlug("Veg Thali (Coastal) (Regular)")).toBe("veg-thali");
    expect(dishSlug("  Mysore   Masala Dosa ")).toBe("mysore-masala-dosa");
  });

  it("returns null for foods without a photo and a /dishes path for those with one", () => {
    expect(dishPhoto("Zzz Unknown Dish (Large)")).toBeNull();
    for (const slug of PHOTO_SLUGS) expect(dishPhoto(slug.replace(/-/g, " "))).toBe(`/dishes/${slug}.webp`);
  });

  it("has a file and a credit for every photo, and a photo for every food", () => {
    const files = readdirSync("public/dishes").filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5));
    expect([...PHOTO_SLUGS].sort()).toEqual(files.sort());
    expect(PHOTO_FOODS.map(dishSlug).sort()).toEqual(files);
    const credits = parseCredits(readFileSync("public/dishes/CREDITS.md", "utf8"));
    expect(credits.map((c) => dishSlug(c.dish)).sort()).toEqual(files);
  });

  it("splits a trailing size from the name", () => {
    expect(splitDishName("Masala Dosa (Large)")).toEqual({ title: "Masala Dosa", size: "Large" });
    expect(splitDishName("Veg Thali (Coastal) (Regular)")).toEqual({ title: "Veg Thali (Coastal)", size: "Regular" });
    expect(splitDishName("Veg Thali (Coastal)")).toEqual({ title: "Veg Thali (Coastal)", size: null });
    expect(splitDishName("Rasmalai")).toEqual({ title: "Rasmalai", size: null });
  });
});

describe("DishCards", () => {
  it("shows a first-letter tile when there is no photo, and never a broken image", () => {
    render([dish()]);
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector("[data-testid='dish-tile']")?.textContent).toBe("Z");
  });

  it("falls back to the tile when the photo fails to load", () => {
    const slug = [...PHOTO_SLUGS][0];
    if (!slug) return; // no photos shipped: nothing to fail
    render([dish({ name: slug.replace(/-/g, " ") })]);
    const img = host.querySelector("img")!;
    expect(img.getAttribute("alt")).toBe(slug.replace(/-/g, " "));
    act(() => img.dispatchEvent(new Event("error")));
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector("[data-testid='dish-tile']")).not.toBeNull();
  });

  it("shows name, size, allergens and price, and labels the row", () => {
    render([dish()]);
    expect(host.querySelector("[role='group']")?.getAttribute("aria-label")).toBe("Spice Express 89 menu");
    expect(host.textContent).toContain("Zzz Unknown Dish");
    expect(host.textContent).toContain("Large");
    expect(host.textContent).toContain("dairy, gluten");
    expect(host.textContent).toContain("₹272");
  });

  it("disables Add for a blocked dish and shows its full reason", () => {
    const reason = "ALLERGEN: 'Peanut Chikki' contains peanut, which you are allergic to";
    render([dish({ safe_for_user: false, blocked_reasons: [reason], allergens: ["peanut"] })]);
    const add = host.querySelector("button[aria-label='Add Zzz Unknown Dish (Large)']") as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(host.textContent).toContain(reason);
    expect(host.textContent).toContain("peanut");
    act(() => add.click());
    expect(editCart).not.toHaveBeenCalled();
  });

  it("calls editCart(id, 1, 'increment') on Add and shows the cart notice", async () => {
    render([dish()]);
    const add = host.querySelector("button[aria-label='Add Zzz Unknown Dish (Large)']") as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    await act(async () => add.click());
    expect(editCart).toHaveBeenCalledWith("D1", 1, "increment");
    expect(host.textContent).toContain("Added to your cart.");
  });

  it("shows no arrows when there is nothing to scroll", () => {
    render([dish(), dish({ dish_id: "D2" })]);
    expect(host.querySelector("button[aria-label^='Show']")).toBeNull();
  });
});