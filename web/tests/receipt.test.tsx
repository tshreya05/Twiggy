import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderReceipt } from "@/components/orders/OrderReceipt";
import type { OrderStatus, OrderView } from "@/lib/api/types";
import { orderCode, resetPrinted } from "@/lib/receipt";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const order = (status: OrderStatus = "PLACED", id = "ord_1002"): OrderView => ({
  order_id: id,
  status,
  restaurant_id: "R035",
  restaurant_name: "Dosa Point 35",
  items: [
    { dish_id: "D0853", name: "Schezwan Fried Rice", quantity: 2, unit_price_inr: 272, line_total_inr: 544 },
    { dish_id: "D0851", name: "Veg Hakka Noodles", quantity: 1, unit_price_inr: 272, line_total_inr: 272 },
  ],
  total_inr: 816,
  eta_min: 30,
  placed_at: "2026-12-27T14:15:00.000Z",
  history: [
    { status: "PLACED", at: "2026-12-27T14:15:00.000Z" },
    ...(status === "DELIVERED" ? [{ status: "DELIVERED" as const, at: "2026-12-27T14:45:00.000Z" }] : []),
  ],
  cancellable: false,
});

let root: Root;
let host: HTMLElement;
const render = (o: OrderView) => act(() => root.render(<OrderReceipt key={o.order_id} order={o} address="12 Lane 5, Pune" />));
const section = () => host.querySelector('section[aria-label="Order receipt"]') as HTMLElement;

function stubMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduced && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }));
}

beforeEach(() => {
  resetPrinted();
  stubMotion(false);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("OrderReceipt", () => {
  it("shows exactly the order's items and a total equal to total_inr, with no fee or tax rows", async () => {
    stubMotion(true); // no count-up, so the total is final immediately
    render(order());
    const rows = [...host.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent));
    expect(rows).toEqual([
      ["Schezwan Fried Rice", "2", "₹544"],
      ["Veg Hakka Noodles", "1", "₹272"],
    ]);
    expect(section().textContent).toContain("Total₹816");
    expect(section().textContent).toContain("No delivery fee or taxes in this demo.");
    expect(section().textContent).toContain("Pay ₹816 in cash on delivery");
    expect(section().textContent).not.toMatch(/GST|tax(?!es in this demo)|fee(?! or taxes)|discount|surcharge/i);
    expect(section().textContent).toContain("12 Lane 5, Pune");
  });

  it("formats the order ID as TWG-XXXXXX", () => {
    expect(orderCode("ord_1002")).toBe("TWG-D_1002");
    expect(orderCode("abcdef123456")).toBe("TWG-123456");
    stubMotion(true);
    render(order("PLACED", "order-9f3a2c"));
    expect(section().textContent).toContain("TWG-9F3A2C");
  });

  it("makes the status pill follow status changes", () => {
    stubMotion(true);
    const labels: [OrderStatus, string][] = [
      ["PLACED", "Placed"], ["ACCEPTED", "Accepted"], ["PREPARING", "Preparing"],
      ["OUT_FOR_DELIVERY", "Out for delivery"], ["DELIVERED", "Delivered"],
    ];
    for (const [status, label] of labels) {
      render(order(status));
      const pill = host.querySelector("[aria-live='polite']")!;
      expect(pill.textContent).toBe(label);
    }
    // Only the pill is a live region.
    expect(host.querySelectorAll("[aria-live]")).toHaveLength(1);
  });

  it("prints once per order ID", () => {
    render(order());
    expect(section().dataset.print).toBe("animating");
    expect(host.querySelectorAll(".receipt-row")).toHaveLength(2);

    act(() => root.unmount());
    root = createRoot(host);
    render(order()); // same order again, as after a reload or a remount
    expect(section().dataset.print).toBe("static");
    expect(host.querySelectorAll(".receipt-row")).toHaveLength(0);

    render(order("PLACED", "ord_other")); // a new order prints
    expect(section().dataset.print).toBe("animating");
  });

  it("skips the animation under reduced motion", () => {
    stubMotion(true);
    render(order());
    expect(section().dataset.print).toBe("static");
    expect(host.querySelector(".receipt-print, .receipt-row, .receipt-stamp-in")).toBeNull();
  });

  it("does not replay the print on a status change", () => {
    render(order("PLACED"));
    render(order("ACCEPTED"));
    expect(section().dataset.print).toBe("animating");
    expect(host.querySelector("[aria-live]")!.textContent).toBe("Accepted");
  });

  it("renders the placed, delivered and cancelled stamps", () => {
    stubMotion(true);
    render(order("PLACED"));
    const stamp = () => host.querySelector("[data-stamp]") as HTMLElement;
    expect(stamp().textContent).toBe("ORDER PLACED");
    expect(stamp().getAttribute("aria-hidden")).toBe("true");

    render(order("DELIVERED"));
    expect(stamp().textContent).toBe("DELIVERED");
    expect(section().textContent).toMatch(/Delivered at \d\d:\d\d/);

    render(order("CANCELLED"));
    expect(stamp().textContent).toBe("CANCELLED");
    const total = [...host.querySelectorAll("span")].find((s) => s.textContent === "₹816" && s.className.includes("line-through"));
    expect(total).toBeTruthy();
    expect(host.textContent).toContain("nothing to pay");
    expect(host.textContent).not.toContain("in cash");
  });

  it("counts the total up to total_inr while printing", async () => {
    render(order());
    const totalText = () => [...host.querySelectorAll("span")].find((s) => s.className.includes("text-[22px]") && s.textContent?.startsWith("₹"))?.textContent;
    expect(totalText()).toBe("₹0");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2200)); // 700 print + 2 rows x 80 + 600 count, plus margin
    });
    expect(totalText()).toBe("₹816");
  });
});