import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockApi } from "@/lib/api/mock";
import { DISHES } from "@/lib/api/mock/seed";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import type { MenuDish } from "@/lib/api/types";
import { browseFilters, menuOrder } from "@/lib/browse";
import { mealNow, suggestions } from "@/lib/suggestions";

const api = new MockApi();
vi.mock("@/lib/api", () => ({ getApi: () => api }));
const editCart = vi.fn();
let items: unknown[] = [];
vi.mock("@/lib/state/GenieProvider", () => ({
  useGenie: () => ({ editCart, cart: { notice: "Your cart has dishes from Desi Darbar 65.", view: { items, total_inr: 0 } } }),
}));

import { Browse } from "@/components/browse/Browse";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
/** Lets time pass in short act() steps, so React renders between checks. */
async function until(check: () => boolean) {
  for (let i = 0; i < 60 && !check(); i++) await act(() => new Promise<void>((r) => setTimeout(r, 50)));
  expect(check()).toBe(true);
}
const button = (label: RegExp) => [...host.querySelectorAll("button")].find((b) => label.test(b.getAttribute("aria-label") ?? b.textContent ?? ""));

beforeEach(async () => {
  localStorage.clear();
  tokenStore.set("mock.browse");
  items = [];
  editCart.mockReset().mockResolvedValue(null);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Browse", () => {
  it("lists restaurants, opens the whole menu with unsuitable dishes marked, and adds one", async () => {
    act(() => root.render(<Browse />));
    await until(() => host.textContent!.includes("Spice Express 89"));
    act(() => button(/Show the full Spice Express 89 menu/)!.click());
    await until(() => host.querySelectorAll("button[aria-label^='Add ']").length > 0);
    const add = (name: RegExp) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => name.test(b.getAttribute("aria-label") ?? ""));
    expect(host.querySelectorAll("ul[aria-label^='Full'] > li")).toHaveLength(DISHES.filter((d) => d.restaurant_id === "R089").length);
    expect(add(/^Add Rogan Josh/)!.disabled).toBe(true); // the demo user is vegetarian
    expect(host.textContent).toMatch(/\d+ dishes, \d+ of them fit your diet and allergies/);
    expect(host.textContent).toMatch(/Rated \d\.\d · \d+ min prep/);
    await act(async () => host.querySelector<HTMLButtonElement>("button[aria-label^='Add ']")!.click());
    expect(editCart).toHaveBeenCalledWith(expect.any(String), 1, "increment");
    expect(button(/Start a new cart/)).toBeUndefined();
  });

  it("shows a closed restaurant's menu without letting anything be added", async () => {
    act(() => root.render(<Browse />));
    await until(() => !!button(/full Desi Darbar 65 menu/));
    act(() => button(/full Desi Darbar 65 menu/)!.click());
    await until(() => host.querySelectorAll("button[aria-label^='Add ']").length > 0);
    expect([...host.querySelectorAll<HTMLButtonElement>("button[aria-label^='Add ']")].every((b) => b.disabled)).toBe(true);
    expect(host.textContent).toContain("This restaurant is closed");
  });

  it("offers a new cart when the current one is from another restaurant", async () => {
    editCart.mockResolvedValueOnce("DIFFERENT_RESTAURANT");
    act(() => root.render(<Browse />));
    await until(() => !!button(/Show the full Spice Express 89 menu/));
    act(() => button(/Show the full Spice Express 89 menu/)!.click());
    await until(() => host.querySelectorAll("button[aria-label^='Add ']").length > 0);
    await act(async () => host.querySelector<HTMLButtonElement>("button[aria-label^='Add ']")!.click());
    await act(async () => button(/Start a new cart/)!.click());
    expect(editCart).toHaveBeenLastCalledWith(expect.any(String), 1, "increment", true);
    expect(button(/Start a new cart/)).toBeUndefined();
  });

  it("filters, says when nothing fits, and clears", async () => {
    act(() => root.render(<Browse />));
    await until(() => host.textContent!.includes("Spice Express 89"));
    act(() => button(/^Chinese$/)!.click());
    await until(() => !host.textContent!.includes("Spice Express 89"));
    expect(host.textContent).toContain("Dosa Point 35");
    act(() => button(/^Seafood$/)!.click());
    await until(() => host.textContent!.includes("Nothing matches"));
    act(() => button(/^Clear filters$/)!.click());
    await until(() => host.textContent!.includes("Spice Express 89"));
  });

  it("links to the cart only when there is something in it", async () => {
    items = [{ quantity: 1 }];
    act(() => root.render(<Browse />));
    expect(host.querySelector("a[href='/#cart']")).not.toBeNull();
    await until(() => host.textContent!.includes("Spice Express 89"));
  });
});

describe("browse rules", () => {
  it("combines the filters that are on", () => {
    expect(browseFilters("  ", null, [])).toEqual({});
    expect(browseFilters(" dosa ", "Chinese", ["Under ₹300", "Spicy"])).toEqual({ query: "dosa", cuisine: "Chinese", max_price: 300, min_spice: 3 });
  });

  it("orders a menu without leaving anything out", () => {
    const d = (dish_id: string, name: string, price_inr: number, safe_for_user = true) =>
      ({ dish_id, name, cuisine: "Chinese", price_inr, spice_level: 2, safe_for_user }) as MenuDish;
    const menu = [d("1", "Egg Noodles", 200, false), d("2", "Dal", 150), d("3", "Veg Noodles", 400), d("4", "Veg Noodles", 200)];
    const ids = (f: object, name = "Dosa Point 35") => menuOrder(menu, f, { name, cuisine: "Chinese" }).map((x) => x.dish_id).join("");
    expect(ids({})).toBe("2341");
    expect(ids({ query: "noodles", max_price: 300 })).toBe("4231");
    expect(ids({ query: "dosa" })).toBe("2341"); // the restaurant matched, not a dish
  });

  it("suggests the usual and tracking only when they make sense", () => {
    const now = new Date("2026-12-24T07:00:00Z");
    expect(suggestions(false, false, now).join()).not.toMatch(/usual|Track/);
    expect(suggestions(true, true, now)).toEqual(expect.arrayContaining(["Get me the usual", "Track my order"]));
  });

  it("suggests a meal by the time in India", () => {
    const at = (utc: string) => mealNow(new Date(`2026-12-24T${utc}:00Z`));
    expect(at("03:30")).toMatch(/breakfast/); // 9 am
    expect(at("07:00")).toMatch(/lunch/); // 12:30 pm
    expect(at("11:30")).toMatch(/snack/); // 5 pm
    expect(at("15:00")).toMatch(/dinner/); // 8:30 pm
    expect(at("20:00")).toMatch(/late-night/); // 1:30 am
  });

  it("mock: a new cart replaces the old one, and a refused dish keeps it", async () => {
    const s = loadState();
    s.cart = { restaurant_id: "R035", lines: [{ dish_id: "D0853", quantity: 1 }], lastChanged: null };
    saveState(s);
    await expect(api.updateCartItem({ dish_id: "D2201", quantity: 1, mode: "increment", clear_cart_first: true })).rejects.toBeTruthy();
    expect((await api.getCart()).restaurant_id).toBe("R035");
    await expect(api.updateCartItem({ dish_id: "D2205", quantity: 1, mode: "increment" })).rejects.toMatchObject({ code: "DIFFERENT_RESTAURANT" });
    expect((await api.updateCartItem({ dish_id: "D2205", quantity: 1, mode: "increment", clear_cart_first: true })).cart.restaurant_id).toBe("R089");
  });
});
