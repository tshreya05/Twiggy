import fc from "fast-check";
import { describe, it } from "vitest";
import { parseAmount } from "@/lib/api/mock/amount";

// Filler words. "rs" is itself an amount prefix, so it would add a second prefixed number.
const word = fc.stringMatching(/^[a-z]{1,8}$/).filter((w) => w !== "rs");
describe("amount properties", () => {
  // Feature: genie-web-ui, Property 29: Amount parsing prefers the prefixed number
  // **Validates: Requirements 19.10**
  it("Property 29: Amount parsing prefers the prefixed number", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.constantFrom("\u20B9", "Rs", "rs", "Rs.", "RS "),
        fc.boolean(),
        fc.boolean(),
        fc.array(fc.integer({ min: 0, max: 99999 }), { maxLength: 3 }),
        word,
        (n, prefix, space, grouped, before, w) => {
          const num = grouped ? n.toLocaleString("en-US") : String(n);
          const lead = before.map((b) => `${w} ${b}`).join(" ");
          const msg = `${lead} pay ${prefix}${space ? " " : ""}${num} ${w}`;
          return parseAmount(msg) === n;
        },
      ),
      { numRuns: 200 },
    );
    // The seed that found the "rs" collision.
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000_000 }), word, (n, w) => parseAmount(`${w} 12 pay Rs ${n} ${w}`) === n),
      { seed: -333132254, numRuns: 200 },
    );
  });

  it("Property 29: no prefix gives the first number; no digits gives null", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 99999 }), { minLength: 1, maxLength: 4 }),
        word,
        (nums, w) => parseAmount(nums.map((x) => `${w} ${x}`).join(" ")) === nums[0],
      ),
      { numRuns: 200 },
    );
    fc.assert(fc.property(word, (w) => parseAmount(`${w} Rs ${w}`) === null), { numRuns: 100 });
  });
});
