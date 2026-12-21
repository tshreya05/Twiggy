import fc from "fast-check";
import { describe, it } from "vitest";
import { spiceMarks } from "@/lib/format";

// Feature: genie-web-ui, Property 2: Spice marks count
// **Validates: Requirements 3.4**
describe("Property 2: Spice marks count", () => {
  it("returns 5 marks with exactly the first clamp(level,0,5) true", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (level) => {
        const marks = spiceMarks(level);
        const k = Math.min(5, Math.max(0, level));
        return (
          marks.length === 5 &&
          marks.filter(Boolean).length === k &&
          marks.every((m, i) => m === i < k)
        );
      }),
      { numRuns: 100 },
    );
  });
});
