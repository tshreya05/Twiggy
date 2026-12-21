import fc from "fast-check";
import { describe, it } from "vitest";
import { formatINR } from "@/lib/format";

describe("formatINR properties", () => {
  // Feature: genie-web-ui, Property 1: Price formatting round-trips
  // **Validates: Requirements 3.3**
  it("Property 1: Price formatting round-trips", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }), (n) => {
        const s = formatINR(n);
        if (!s.startsWith("\u20B9")) return false;
        if (s.includes(".")) return false;
        const body = s.slice(1);
        if (Number(body.replace(/,/g, "")) !== n) return false;
        const groups = body.split(",");
        const last = groups[groups.length - 1];
        const rest = groups.slice(0, -1);
        if (rest.length > 0 && last.length !== 3) return false;
        // first group may be 1-2 digits; the rest exactly 2
        return rest.every((g, i) => (i === 0 ? g.length >= 1 && g.length <= 2 : g.length === 2));
      }),
      { numRuns: 100 },
    );
  });
});
