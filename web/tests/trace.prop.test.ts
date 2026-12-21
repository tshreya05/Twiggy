import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { traceSummary } from "@/lib/chat/reducer";

// Feature: genie-web-ui, Property 16: Trace summary format
// **Validates: Requirements 10.2**
describe("Property 16: Trace summary format", () => {
  it("formats count, singular/plural word and joined names", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ name: fc.string({ maxLength: 20 }) }), { minLength: 1, maxLength: 12 }),
        (steps) => {
          const n = steps.length;
          const word = n === 1 ? "step" : "steps";
          expect(traceSummary(steps)).toBe(`${n} ${word} · ${steps.map((s) => s.name).join(" → ")}`);
        },
      ),
      { numRuns: 100 },
    );
  });
});
