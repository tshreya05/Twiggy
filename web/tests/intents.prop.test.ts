import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { matchIntent } from "@/lib/api/mock/intents";

// Feature: genie-web-ui, Property 28: Intent matching is case-insensitive and whole-word
// Validates: Requirements 19.1, 19.15
describe("Property 28: Intent matching is case-insensitive and whole-word", () => {
  it("is invariant under random letter case changes", () => {
    const words = ["track", "usual", "peanut", "spicy", "dinner", "two", "yes", "no", "last week", "hello"];
    const msg = fc.array(fc.oneof(fc.constantFrom(...words), fc.string({ maxLength: 8 })), { maxLength: 6 }).map((a) => a.join(" "));
    fc.assert(
      fc.property(msg, fc.array(fc.boolean(), { minLength: 200, maxLength: 200 }), (s, flips) => {
        let i = 0;
        const changed = [...s].map((c) => (flips[i++ % flips.length] ? c.toUpperCase() : c.toLowerCase())).join("");
        expect(matchIntent(changed)).toBe(matchIntent(s));
      }),
      { numRuns: 100 },
    );
  });

  it("does not match a keyword embedded in a longer word", () => {
    const embedded = [
      ["yesterday", "confirm"],
      ["spicyness", "spicy"],
      ["twofold", "two"],
      ["tracking", "track"],
      ["dinners", "dinner"],
      ["unusual", "usual"],
      ["previews", "confirm"],
      ["reordered", "usual"],
      ["peanutty", "peanut"],
      ["confirmation", "confirm"],
    ] as const;
    fc.assert(
      fc.property(
        fc.constantFrom(...embedded),
        fc.constantFrom("", "x", "hi", "123"),
        fc.constantFrom("", "x", "ok", "99"),
        (([word, intent], pre, post) => {
          expect(matchIntent(`${pre ? pre + " " : ""}${word}${post ? " " + post : ""}`)).not.toBe(intent);
        }) as (e: readonly [string, string], pre: string, post: string) => void,
      ),
      { numRuns: 100 },
    );
  });
});
