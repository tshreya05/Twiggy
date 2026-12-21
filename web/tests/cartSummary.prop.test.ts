import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { cartSummary } from "@/lib/profileSummary";
import { formatINR } from "@/lib/format";
import type { CartLine, CartView } from "@/lib/api/types";

const lineArb: fc.Arbitrary<CartLine> = fc.record({
  dish_id: fc.string({ minLength: 1, maxLength: 8 }),
  name: fc.string({ minLength: 1, maxLength: 20 }),
  quantity: fc.integer({ min: 1, max: 10 }),
  unit_price_inr: fc.integer({ min: 0, max: 5000 }),
  line_total_inr: fc.integer({ min: 0, max: 50000 }),
});

const cartArb: fc.Arbitrary<CartView> = fc.record({
  restaurant_id: fc.option(fc.string({ minLength: 1, maxLength: 8 }), { nil: null }),
  restaurant_name: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: null }),
  items: fc.array(lineArb, { minLength: 1, maxLength: 8 }),
  total_inr: fc.integer({ min: 0, max: 1_000_000 }),
  budget_inr: fc.integer({ min: 0, max: 100_000 }),
  eta_min: fc.option(fc.integer({ min: 0, max: 120 }), { nil: null }),
  valid: fc.boolean(),
  violations: fc.constant([]),
});

describe("cartSummary properties", () => {
  // Feature: genie-web-ui, Property 7: Cart summary format
  // **Validates: Requirements 5.4**
  it("Property 7: Cart summary format", () => {
    fc.assert(
      fc.property(cartArb, (c) => {
        const q = c.items.reduce((s, l) => s + l.quantity, 0);
        const word = q === 1 ? "item" : "items";
        expect(cartSummary(c)).toBe(`Cart \u00B7 ${formatINR(c.total_inr)} \u00B7 ${q} ${word}`);
      }),
      { numRuns: 100 },
    );
  });
});
