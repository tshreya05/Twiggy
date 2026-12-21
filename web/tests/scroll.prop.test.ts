import fc from "fast-check";
import { describe, it } from "vitest";
import { isNearBottom } from "@/lib/scroll";

// Feature: genie-web-ui, Property 12: Auto-scroll only near the bottom
describe("Property 12: Auto-scroll only near the bottom", () => {
  it("returns true exactly when scrollHeight - scrollTop - clientHeight <= threshold", () => {
    // **Validates: Requirements 7.16, 7.17**
    const n = fc.integer({ min: 0, max: 100000 });
    fc.assert(
      fc.property(n, n, n, n, (scrollTop, clientHeight, scrollHeight, threshold) => {
        return (
          isNearBottom(scrollTop, clientHeight, scrollHeight, threshold) ===
          scrollHeight - scrollTop - clientHeight <= threshold
        );
      }),
      { numRuns: 100 },
    );
  });
});
