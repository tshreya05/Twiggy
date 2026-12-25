import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { MockApi } from "@/lib/api/mock";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import type { CartView, PreviewOrder } from "@/lib/api/types";
import { checkoutProblem, isBlocked, sameCart } from "@/lib/checkout";

let view: CartView;
let streaming = false;
const previewOrder = vi.fn();
const placeOrder = vi.fn();
vi.mock("@/lib/state/GenieProvider", () => ({
  useGenie: () => ({ cart: { view }, chat: { streaming }, previewOrder, placeOrder }),
}));

import { Checkout } from "@/components/rail/Checkout";
import { MobileSheet } from "@/components/rail/MobileSheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cartOf = (quantity: number, over: Partial<CartView> = {}): CartView => ({
  restaurant_id: "R035", restaurant_name: "Dosa Point 35", total_inr: 272 * quantity, budget_inr: 5000, eta_min: 29,
  valid: true, violations: [],
  items: [{ dish_id: "D0853", name: "Schezwan Fried Rice", quantity, unit_price_inr: 272, line_total_inr: 272 * quantity }],
  ...over,
});
const previewOf = (cart: CartView, over: Partial<PreviewOrder> = {}): PreviewOrder => ({
  confirmation_id: "cnf_1", expires_at: new Date(Date.now() + 300_000).toISOString(), cart, total_inr: cart.total_inr,
  delivery_address: "12 Test Lane", eta_min: 29, requires_extra_confirmation: cart.total_inr > 2000, message: "", ...over,
});

let root: Root;
let host: HTMLElement;
const render = () => act(() => root.render(<Checkout><p>the cart</p></Checkout>));
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
const click = (label: string) => act(async () => button(label)!.click());

beforeEach(() => {
  view = cartOf(1);
  streaming = false;
  previewOrder.mockReset().mockImplementation(async () => previewOf(view));
  placeOrder.mockReset().mockResolvedValue(undefined);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Checkout", () => {
  it("reviews first and places only on the second click", async () => {
    render();
    await click("Review order");
    expect(placeOrder).not.toHaveBeenCalled();
    expect(host.textContent).toContain("12 Test Lane");
    expect(host.textContent).toContain("Pay in cash on delivery");
    expect(host.textContent).not.toContain("the cart");
    await click("Place order");
    expect(placeOrder).toHaveBeenCalledTimes(1);
    expect(placeOrder).toHaveBeenCalledWith("cnf_1", null);
  });

  it("goes back to the cart without ordering", async () => {
    render();
    await click("Review order");
    await click("Back to cart");
    expect(host.textContent).toContain("the cart");
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it("needs the amount ticked for a large order, and sends that amount", async () => {
    view = cartOf(8);
    render();
    await click("Review order");
    expect(button("Place order")!.disabled).toBe(true);
    act(() => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await click("Place order");
    expect(placeOrder).toHaveBeenCalledWith("cnf_1", 2176);
  });

  it("drops the review when the cart changes underneath it", async () => {
    render();
    await click("Review order");
    view = cartOf(2);
    render();
    expect(host.textContent).toContain("the cart");
    expect(button("Place order")).toBeUndefined();
  });

  it("is off for a blocked cart and while Genie is replying", () => {
    view = cartOf(1, { violations: [{ kind: "allergen", message: "contains peanut", dish_id: "D0853" }] });
    render();
    expect(button("Review order")!.disabled).toBe(true);
    view = cartOf(1, { violations: [{ kind: "budget", message: "over budget", dish_id: null }] });
    render();
    expect(button("Review order")!.disabled).toBe(false);
    streaming = true;
    render();
    expect(button("Review order")!.disabled).toBe(true);
  });

  it("offers a new review when the preview has expired", async () => {
    previewOrder.mockResolvedValueOnce(previewOf(view, { expires_at: new Date(Date.now() - 1000).toISOString() }));
    render();
    await click("Review order");
    expect(button("Place order")).toBeUndefined();
    await click("Review again");
    expect(button("Place order")!.disabled).toBe(false);
  });

  it("keeps the review after a network error, and leaves it when the server refuses", async () => {
    render();
    await click("Review order");
    placeOrder.mockRejectedValueOnce(new ApiError("network", "You appear to be offline."));
    await click("Place order");
    expect(host.querySelector("[role=alert]")!.textContent).toContain("offline");
    placeOrder.mockRejectedValueOnce(new ApiError("http", "Call preview_order first.", 409, "CART_CHANGED"));
    await click("Place order");
    expect(host.textContent).toContain("the cart");
    expect(host.querySelector("[role=alert]")!.textContent).toContain("nothing was ordered");
  });
});

describe("the phone's cart bar", () => {
  const bar = (canOrder = true, busy = false) =>
    act(() =>
      root.render(
        <MobileSheet summary="Cart · ₹272 · 1 item" canOrder={canOrder} busy={busy}>
          <Checkout><p>the cart</p></Checkout>
        </MobileSheet>,
      ),
    );

  it("goes straight to the summary, and orders only from there", async () => {
    bar();
    expect(previewOrder).not.toHaveBeenCalled();
    await click("Place order");
    expect(previewOrder).toHaveBeenCalledTimes(1);
    expect(placeOrder).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Review your order");
    await click("Place order");
    expect(placeOrder).toHaveBeenCalledWith("cnf_1", null);
  });

  it("shows the cart, not a summary, when the cart can't be ordered", async () => {
    view = cartOf(1, { violations: [{ kind: "allergen", message: "contains peanut", dish_id: "D0853" }] });
    bar();
    await click("Place order");
    expect(previewOrder).not.toHaveBeenCalled();
    expect(host.querySelector("[aria-expanded=true]")).not.toBeNull();
    expect(host.textContent).toContain("the cart");
  });

  it("opens the cart for editing, waits for Genie, and offers nothing for an empty cart", async () => {
    bar();
    await click("Cart · ₹272 · 1 item");
    expect(host.querySelector("[aria-expanded=true]")).not.toBeNull();
    expect(button("Place order")).toBeUndefined();
    await click("Cart · ₹272 · 1 itemClose");
    bar(true, true);
    expect(button("Place order")!.disabled).toBe(true);
    bar(false);
    expect(button("Place order")).toBeUndefined();
  });
});

describe("checkout rules", () => {
  it("compares carts by dish, quantity and price", () => {
    expect(sameCart(cartOf(1), cartOf(1, { eta_min: 40 }))).toBe(true);
    expect(sameCart(cartOf(1), cartOf(2))).toBe(false);
    expect(isBlocked(cartOf(1))).toBe(false);
  });

  it("never shows the user a message written for the agent", () => {
    for (const code of ["CART_CHANGED", "CONFIRMATION_EXPIRED", "CONFIRMATION_NOT_FOUND", "CONFIRMATION_USED", "AMOUNT_NOT_CONFIRMED"]) {
      expect(checkoutProblem(new ApiError("http", "Call preview_order", 409, code)).message).not.toContain("preview_order");
    }
  });
});

describe("mock checkout", () => {
  const seed = (quantity: number) => {
    localStorage.clear();
    tokenStore.set("mock.checkout");
    const s = loadState();
    s.cart = { restaurant_id: "R035", lines: [{ dish_id: "D0853", quantity }], lastChanged: null };
    s.orders = [];
    saveState(s);
  };

  it("follows the server's gate: exact amount, single use, unchanged cart", async () => {
    const api = new MockApi();
    seed(8);
    const p = await api.previewOrder();
    expect(loadState().orders).toHaveLength(0);
    await expect(api.placeOrder({ confirmation_id: p.confirmation_id, confirmed_total_inr: null })).rejects.toMatchObject({ code: "AMOUNT_NOT_CONFIRMED" });
    await api.placeOrder({ confirmation_id: p.confirmation_id, confirmed_total_inr: p.total_inr });
    await expect(api.placeOrder({ confirmation_id: p.confirmation_id, confirmed_total_inr: p.total_inr })).rejects.toBeInstanceOf(ApiError);
    expect(loadState().orders).toHaveLength(1);

    seed(1);
    const q = await api.previewOrder();
    await api.updateCartItem({ dish_id: "D0853", quantity: 1, mode: "increment" });
    await expect(api.placeOrder({ confirmation_id: q.confirmation_id, confirmed_total_inr: null })).rejects.toMatchObject({ code: "CART_CHANGED" });
  });
});
