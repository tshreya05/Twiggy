import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { changedLines } from "@/lib/cartDiff";
import type { CartLine, CartView } from "@/lib/api/types";

const idArb = fc.constantFrom("a", "b", "c", "d", "e", "f");
const linesArb: fc.Arbitrary<CartLine[]> = fc
  .uniqueArray(fc.tuple(idArb, fc.integer({ min: 1, max: 5 })), {
    selector: (t) => t[0],
    maxLength: 6,
  })
  .map((ts) =>
    ts.map(([id, q]) => ({
      dish_id: id,
      name: id,
      quantity: q,
      unit_price_inr: 100,
      line_total_inr: 100 * q,
    })),
  );
const cartArb: fc.Arbitrary<CartView> = linesArb.map((items) => ({
  restaurant_id: null,
  restaurant_name: null,
  items,
  total_inr: 0,
  budget_inr: 0,
  eta_min: null,
  valid: true,
  violations: [],
}));

describe("cartDiff properties", () => {
  // Feature: genie-web-ui, Property 20: Changed lines detection
  // **Validates: Requirements 12.12**
  it("changedLines returns exactly new or quantity-changed dish ids", () => {
    fc.assert(
      fc.property(fc.option(cartArb, { nil: null }), cartArb, (prev, next) => {
        const prevQty = new Map((prev?.items ?? []).map((l) => [l.dish_id, l.quantity]));
        const expected = next.items
          .filter((l) => prevQty.get(l.dish_id) !== l.quantity)
          .map((l) => l.dish_id);
        const got = changedLines(prev, next);
        expect([...got].sort()).toEqual([...expected].sort());
        for (const id of got) expect(next.items.some((l) => l.dish_id === id)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
