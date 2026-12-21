import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatINR, spiceMarks } from "@/lib/format";

describe("formatINR", () => {
  it("formats with Indian grouping and no decimals", () => {
    expect(formatINR(285)).toBe("\u20B9285");
    expect(formatINR(2240)).toBe("\u20B92,240");
    expect(formatINR(1234567)).toBe("\u20B912,34,567");
    expect(formatINR(0)).toBe("\u20B90");
    expect(formatINR(99.5)).toBe("\u20B9100");
  });
});

describe("spiceMarks", () => {
  it("has length 5 and the first clamp(level,0,5) true", () => {
    fc.assert(
      fc.property(fc.integer({ min: -20, max: 20 }), (level) => {
        const marks = spiceMarks(level);
        const k = Math.min(5, Math.max(0, level));
        expect(marks).toHaveLength(5);
        expect(marks.filter(Boolean)).toHaveLength(k);
        expect(marks.every((m, i) => m === i < k)).toBe(true);
      }),
    );
  });
});
