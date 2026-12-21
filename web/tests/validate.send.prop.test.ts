import fc from "fast-check";
import { describe, it } from "vitest";
import { canSend } from "@/lib/validate";

// Feature: genie-web-ui, Property 15: Whitespace never sends
// **Validates: Requirements 9.5**
describe("Property 15: Whitespace never sends", () => {
  it("canSend(s) is true exactly when s.trim().length > 0", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (s) => {
        return canSend(s) === s.trim().length > 0;
      }),
      { numRuns: 200 },
    );
  });

  it("whitespace-only strings never send", () => {
    const ws = fc.stringOf(fc.constantFrom(" ", "\t", "\n", "\r", "\u00a0", "\u2003", "\u3000"));
    fc.assert(fc.property(ws, (s) => canSend(s) === false), { numRuns: 100 });
  });
});
