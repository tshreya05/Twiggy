import { describe, expect, it } from "vitest";
import { budgetMeter } from "@/lib/budget";
import { changedLines } from "@/lib/cartDiff";
import { pickLatestActive } from "@/lib/timeline";
import type { CartView, OrderView } from "@/lib/api/types";

const cart = (items: [string, number][]): CartView => ({
  restaurant_id: "r", restaurant_name: "R", total_inr: 0, budget_inr: 500, eta_min: 20, valid: true, violations: [],
  items: items.map(([dish_id, quantity]) => ({ dish_id, name: dish_id, quantity, unit_price_inr: 10, line_total_inr: 10 * quantity })),
});

describe("changedLines", () => {
  it("reports new and quantity-changed lines only", () => {
    expect(changedLines(cart([["a", 1], ["b", 2]]), cart([["a", 1], ["b", 3], ["c", 1]]))).toEqual(["b", "c"]);
    expect(changedLines(null, cart([["a", 1]]))).toEqual(["a"]);
    expect(changedLines(cart([["a", 1]]), cart([]))).toEqual([]);
  });
});

describe("budgetMeter", () => {
  it("assigns levels at the thresholds", () => {
    expect(budgetMeter(425, 500).level).toBe("ok");
    expect(budgetMeter(426, 500).level).toBe("warn");
    expect(budgetMeter(500, 500).level).toBe("warn");
    expect(budgetMeter(501, 500)).toMatchObject({ level: "over", fill: 1 });
  });
  it("handles a non-positive budget", () => {
    expect(budgetMeter(0, 0)).toEqual({ ratio: 0, fill: 0, level: "ok" });
    expect(budgetMeter(10, -5).level).toBe("over");
  });
});

describe("pickLatestActive", () => {
  const o = (id: string, status: OrderView["status"], placed_at: string) =>
    ({ order_id: id, status, placed_at }) as OrderView;
  it("returns the most recent order only if it is non-terminal", () => {
    const orders = [o("1", "PLACED", "2025-01-01T10:00:00Z"), o("2", "PREPARING", "2025-01-01T11:00:00Z")];
    expect(pickLatestActive(orders)?.order_id).toBe("2");
    const withDelivered = [...orders, o("3", "DELIVERED", "2025-01-01T12:00:00Z")];
    expect(pickLatestActive(withDelivered)).toBeNull();
    expect(pickLatestActive([])).toBeNull();
  });
});
