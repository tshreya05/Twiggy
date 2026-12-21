import fc from "fast-check";
import { describe, it } from "vitest";
import type { PreviewOrder } from "@/lib/api/types";
import { formatINR } from "@/lib/format";
import { confirmMessage, previewState } from "@/lib/preview";
import { parseAmount } from "@/lib/api/mock/amount";

const T0 = Date.UTC(2025, 0, 1);
const previewArb = fc
  .record({
    offset: fc.integer({ min: -600000, max: 600000 }),
    total: fc.integer({ min: 1, max: 10_000_000 }),
    extra: fc.boolean(),
  })
  .map(
    ({ offset, total, extra }) =>
      ({
        confirmation_id: "c1",
        expires_at: new Date(T0 + offset).toISOString(),
        cart: {} as PreviewOrder["cart"],
        total_inr: total,
        delivery_address: null,
        eta_min: 30,
        requires_extra_confirmation: extra,
        message: "",
      }) as PreviewOrder,
  );

describe("preview properties", () => {
  // Feature: genie-web-ui, Property 22: Preview button state
  // **Validates: Requirements 13.7, 13.9**
  it("Property 22: Preview button state", () => {
    fc.assert(
      fc.property(
        previewArb,
        fc.integer({ min: -700000, max: 700000 }),
        fc.boolean(),
        (p, dn, ticked) => {
          const now = T0 + dn;
          const r = previewState(p, now, ticked);
          const expired = now >= Date.parse(p.expires_at);
          return (
            r.expired === expired &&
            r.canPlace === (!expired && (!p.requires_extra_confirmation || ticked))
          );
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: genie-web-ui, Property 23: Confirmation message matches the amount
  // **Validates: Requirements 13.4, 13.5**
  it("Property 23: Confirmation message matches the amount", () => {
    fc.assert(
      fc.property(previewArb, (p) => {
        const m = confirmMessage(p);
        if (!p.requires_extra_confirmation) return m === "yes";
        return (
          m === `Yes, place the order for ${formatINR(p.total_inr)}` &&
          parseAmount(m) === p.total_inr
        );
      }),
      { numRuns: 200 },
    );
  });
});
