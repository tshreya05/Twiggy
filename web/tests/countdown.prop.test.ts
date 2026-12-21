import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { formatCountdown } from "@/lib/countdown";
describe("countdown properties", () => {
  // Feature: genie-web-ui, Property 21: Countdown format
  // **Validates: Requirements 13.2**
  it("Property 21: Countdown format", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e7, max: 1e9, noNaN: true }), (ms) => {
        const s = formatCountdown(ms);
        expect(s).toMatch(/^\d+:[0-5]\d$/);
        if (ms <= 0) return s === "0:00";
        const [m, sec] = s.split(":").map(Number);
        return m * 60 + sec === Math.ceil(ms / 1000);
      }),
      { numRuns: 200 },
    );
  });
});
