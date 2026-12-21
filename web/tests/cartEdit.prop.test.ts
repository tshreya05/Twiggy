import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { applyCartEdit, type CartState } from "@/lib/state/cartState";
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
  items: fc.array(lineArb, { maxLength: 8 }),
  total_inr: fc.integer({ min: 0, max: 1_000_000 }),
  budget_inr: fc.integer({ min: 0, max: 100_000 }),
  eta_min: fc.option(fc.integer({ min: 0, max: 120 }), { nil: null }),
  valid: fc.boolean(),
  violations: fc.constant([]),
});
const stateArb: fc.Arbitrary<CartState> = fc.record({
  view: cartArb,
  loading: fc.constant(false),
  notice: fc.option(fc.string(), { nil: null }),
  changed: fc.array(fc.string({ maxLength: 10 }), { maxLength: 3 }),
});

describe("cart edit properties", () => {
  // Feature: genie-web-ui, Property 18: Rejected cart edits keep the previous cart
  // **Validates: Requirements 12.6, 11.5**
  it("Property 18: Rejected cart edits keep the previous cart", () => {
    fc.assert(
      fc.property(stateArb, fc.string({ minLength: 1, maxLength: 80 }), (prev, message) => {
        const before = structuredClone(prev.view);
        const next = applyCartEdit(prev, { ok: false, message });
        expect(next.view).toEqual(before);
        expect(next.notice).toBe(message);
      }),
      { numRuns: 100 },
    );
  });
});
