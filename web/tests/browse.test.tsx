import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockApi } from "@/lib/api/mock";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import type { RestaurantSummary } from "@/lib/api/types";
import { browseFilters, menuFilters } from "@/lib/browse";
import { suggestions } from "@/lib/suggestions";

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
  it("lists restaurants, opens a menu with only safe dishes, and adds one", async () => {
    act(() => root.render(<Browse />));
    await until(() => host.textContent!.includes("Spice Express 89"));
    expect(button(/Desi Darbar 65 menu/)).toBeUndefined(); // closed: listed, but not orderable
    act(() => button(/Show the Spice Express 89 menu/)!.click());
    await until(() => host.querySelectorAll("button[aria-label^='Add ']").length > 0);
    expect(host.textContent).not.toContain("Rogan Josh"); // the demo user is vegetarian
    expect(host.textContent).toMatch(/hidden because of your diet or\s+allergies/);
    expect(host.textContent).toMatch(/Rated \d\.\d · \d+ min prep/);
    await act(async () => host.querySelector<HTMLButtonElement>("button[aria-label^='Add ']")!.click());
    expect(editCart).toHaveBeenCalledWith(expect.any(String), 1, "increment");
    expect(button(/Start a new cart/)).toBeUndefined();
  });

  it("offers a new cart when the current one is from another restaurant", async () => {
    editCart.mockResolvedValueOnce("DIFFERENT_RESTAURANT");
    act(() => root.render(<Browse />));
    await until(() => !!button(/Show the Spice Express 89 menu/));
    act(() => button(/Show the Spice Express 89 menu/)!.click());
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

  it("opens the full menu when the restaurant matched, and only matching dishes otherwise", () => {
    const r = { name: "Dosa Point 35", cuisine: "Chinese" } as RestaurantSummary;
    expect(menuFilters({ query: "Dosa" }, r).dish_query).toBeUndefined();
    expect(menuFilters({ query: "noodles", max_price: 300 }, r)).toMatchObject({ dish_query: "noodles", max_price: 300 });
  });

  it("suggests the usual and tracking only when they make sense", () => {
    expect(suggestions(false, false).join()).not.toMatch(/usual|Track/);
    expect(suggestions(true, true)).toEqual(expect.arrayContaining(["Get me the usual", "Track my order"]));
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
