import fc from "fast-check";
import { describe, it } from "vitest";
import { validateAuth, validateBudget } from "@/lib/validate";

const text = fc.oneof(
  fc.string({ unit: "binary" }),
  fc.stringMatching(/^[ \t\n]{0,4}$/),
  fc.stringMatching(/^[ ]{0,2}[a-z0-9@.]{1,8}[ ]{0,2}$/),
);

// Feature: genie-web-ui, Property 25: Auth field validation
// **Validates: Requirements 15.9**
describe("Property 25: Auth field validation", () => {
  it("errors exactly for required fields whose trimmed value is empty", () => {
    fc.assert(
      fc.property(
        fc.record({ name: text, email: text, password: text }),
        fc.constantFrom("login" as const, "signup" as const),
        (f, mode) => {
          const errs = validateAuth(f, mode);
          const expected = {
            name: mode === "signup" && f.name.trim() === "",
            email: f.email.trim() === "",
            password: f.password.trim() === "",
          };
          return (["name", "email", "password"] as const).every(
            (k) => (errs[k] !== undefined) === expected[k],
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});

// Feature: genie-web-ui, Property 26: Budget validation
// **Validates: Requirements 16.10**
describe("Property 26: Budget validation", () => {
  const budgetInput = fc.oneof(
    fc.string({ unit: "binary" }),
    fc.stringMatching(/^[ ]{0,2}[0-9]{0,6}[ ]{0,2}$/),
    fc.stringMatching(/^[ ]{0,2}[-+0-9.a-z]{0,6}[ ]{0,2}$/),
  );
  it("returns null exactly when trimmed input is digits with value > 0", () => {
    fc.assert(
      fc.property(budgetInput, (s) => {
        const t = s.trim();
        const valid = /^\d+$/.test(t) && Number(t) > 0;
        return (validateBudget(s) === null) === valid;
      }),
      { numRuns: 200 },
    );
  });
});
