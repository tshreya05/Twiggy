import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { chatReducer, initialChatState, type ChatState } from "@/lib/chat/reducer";
import type { ChatEvent } from "@/lib/api/client";

// Feature: genie-web-ui, Property 10: Tool steps correlate by call_id
// **Validates: Requirements 7.4, 7.5**

type EndSpec = { ok: boolean; duration_ms: number; result?: number; error?: string };

const endArb: fc.Arbitrary<EndSpec> = fc.record(
  {
    ok: fc.boolean(),
    duration_ms: fc.integer({ min: 0, max: 5000 }),
    result: fc.integer(),
    error: fc.string({ maxLength: 20 }),
  },
  { requiredKeys: ["ok", "duration_ms"] },
);

const scenarioArb = fc
  .integer({ min: 1, max: 8 })
  .chain((n) =>
    fc.record({
      n: fc.constant(n),
      names: fc.array(fc.string({ minLength: 1, maxLength: 8 }), { minLength: n, maxLength: n }),
      ends: fc.array(fc.option(endArb, { nil: undefined }), { minLength: n, maxLength: n }),
      endOrder: fc.shuffledSubarray(Array.from({ length: n }, (_, i) => i), { minLength: n, maxLength: n }),
      noise: fc.array(fc.string({ maxLength: 10 }), { maxLength: 4 }),
      unknownEnd: fc.boolean(),
    }),
  );

describe("Property 10: Tool steps correlate by call_id", () => {
  it("applies each tool_end to its own step and keeps start order", () => {
    fc.assert(
      fc.property(scenarioArb, ({ n, names, ends, endOrder, noise, unknownEnd }) => {
        const ids = Array.from({ length: n }, (_, i) => `call_${i}`);
        let s: ChatState = chatReducer(initialChatState, { type: "USER_SENT", id: "u", genieId: "g", text: "hi" });
        const apply = (event: ChatEvent) => {
          s = chatReducer(s, { type: "STREAM_EVENT", event });
        };
        ids.forEach((id, i) => apply({ event: "tool_start", data: { call_id: id, name: names[i], args: { i } } }));
        // interleave ends (in shuffled order) with text deltas
        endOrder.forEach((i, k) => {
          const e = ends[i];
          if (noise[k] !== undefined) apply({ event: "text_delta", data: { text: noise[k] } });
          if (e) {
            apply({
              event: "tool_end",
              data: { call_id: ids[i], ok: e.ok, duration_ms: e.duration_ms, result: e.result, error: e.error },
            });
          }
        });
        if (unknownEnd) apply({ event: "tool_end", data: { call_id: "unknown", ok: true, duration_ms: 1 } });

        const msg = s.messages[s.messages.length - 1];
        if (msg.role !== "genie") throw new Error("expected genie message");
        expect(msg.steps.map((x) => x.call_id)).toEqual(ids);
        msg.steps.forEach((step, i) => {
          expect(step.name).toBe(names[i]);
          const e = ends[i];
          if (e) {
            expect(step.status).toBe(e.ok ? "ok" : "error");
            expect(step.duration_ms).toBe(e.duration_ms);
            expect(step.result).toBe(e.result);
            expect(step.error).toBe(e.error);
          } else {
            expect(step.status).toBe("running");
          }
        });
      }),
      { numRuns: 100 },
    );
  });
});
