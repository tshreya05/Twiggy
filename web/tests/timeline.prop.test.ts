import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { pickLatestActive, timelineSteps } from "@/lib/timeline";
import type { OrderStatus, OrderView } from "@/lib/api/types";

const ALL: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
const FLOW = ALL.slice(0, 5);
const iso = (n: number) => new Date(n).toISOString();
const tsArb = fc.integer({ min: 1_600_000_000_000, max: 1_900_000_000_000 });

const orderArb = (status: fc.Arbitrary<OrderStatus>, placed: fc.Arbitrary<number> = tsArb) =>
  fc
    .record({
      status,
      placed,
      history: fc.array(fc.record({ status: fc.constantFrom(...ALL), at: tsArb.map(iso) }), { maxLength: 8 }),
    })
    .map(
      ({ status, placed, history }): OrderView => ({
        order_id: "o",
        status,
        restaurant_id: "r",
        restaurant_name: "R",
        items: [],
        total_inr: 0,
        eta_min: 10,
        placed_at: iso(placed),
        history,
        cancellable: false,
      }),
    );

describe("timeline properties", () => {
  // Feature: genie-web-ui, Property 17: Latest active order selection
  // **Validates: Requirements 12.2**
  it("Property 17: Latest active order selection", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(tsArb, { maxLength: 10 }).chain((times) =>
          fc.tuple(...times.map((t) => orderArb(fc.constantFrom(...ALL), fc.constant(t)))),
        ),
        (orders) => {
          const got = pickLatestActive(orders);
          if (orders.length === 0) return got === null;
          const latest = orders.reduce((a, b) => (Date.parse(b.placed_at) > Date.parse(a.placed_at) ? b : a));
          const active = latest.status !== "DELIVERED" && latest.status !== "CANCELLED";
          expect(got).toBe(active ? latest : null);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: genie-web-ui, Property 24: Timeline step states
  // **Validates: Requirements 14.1, 14.2, 14.4, 14.5**
  it("Property 24: Timeline step states (non-cancelled)", () => {
    fc.assert(
      fc.property(orderArb(fc.constantFrom(...FLOW)), (o) => {
        const steps = timelineSteps(o);
        expect(steps.map((s) => s.key)).toEqual(FLOW);
        const idx = FLOW.indexOf(o.status);
        steps.forEach((s, i) => {
          const expected = i < idx ? "done" : i === idx ? (o.status === "DELIVERED" ? "done" : "current") : "future";
          expect(s.state).toBe(expected);
          if (s.state === "done" && o.history.some((h) => h.status === s.key)) {
            expect(s.at).toBeDefined();
          }
        });
      }),
      { numRuns: 100 },
    );
  });

  it("Property 24: Timeline step states (cancelled)", () => {
    fc.assert(
      fc.property(orderArb(fc.constant<OrderStatus>("CANCELLED")), (o) => {
        const steps = timelineSteps(o);
        expect(steps[steps.length - 1].state).toBe("cancelled");
        expect(steps.some((s) => s.state === "current")).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
