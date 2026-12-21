import fc from "fast-check";
import { describe, it } from "vitest";
import { formatINR } from "@/lib/format";
import { profileSummary } from "@/lib/profileSummary";
import type { Diet, Profile } from "@/lib/api/types";

const LABEL: Record<Diet, string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};

const word = fc.stringMatching(/^[a-z]{1,10}$/);
const profileArb: fc.Arbitrary<Profile> = fc.record({
  name: fc.option(word, { nil: null }),
  email: fc.option(word, { nil: null }),
  city: fc.oneof(fc.constant(""), word),
  address: fc.option(word, { nil: null }),
  diet: fc.constantFrom<Diet>("veg", "jain", "eggetarian", "nonveg"),
  allergens: fc.array(word, { maxLength: 4 }),
  default_budget_inr: fc.integer({ min: 0, max: 100000 }),
});

describe("profileSummary properties", () => {
  // Feature: genie-web-ui, Property 6: Profile summary format
  // **Validates: Requirements 5.1**
  it("Property 6: Profile summary format", () => {
    fc.assert(
      fc.property(profileArb, (p) => {
        const parts = [
          LABEL[p.diet],
          p.allergens.length > 0 ? "no " + p.allergens.join(", ") : "",
          formatINR(p.default_budget_inr),
          p.city,
        ].filter((s) => s.length > 0);
        return profileSummary(p) === parts.join(" \u00B7 ");
      }),
      { numRuns: 100 },
    );
  });
});
