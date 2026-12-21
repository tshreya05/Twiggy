import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { budgetMeter } from "@/lib/budget";

// Feature: genie-web-ui, Property 19: Budget meter levels
// **Validates: Requirements 12.8, 12.9, 12.10**
describe("Property 19: Budget meter levels", () => {
  it("fill is min(total/budget, 1) and level follows thresholds", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (total, budget) => {
          const r = total / budget;
          const m = budgetMeter(total, budget);
          expect(m.fill).toBeCloseTo(Math.min(r, 1), 10);
          const expected = r <= 0.85 ? "ok" : r <= 1 ? "warn" : "over";
          expect(m.level).toBe(expected);
        },
      ),
      { numRuns: 100 },
    );
  });
});
