import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chatReducer, initialChatState, type ChatState } from "@/lib/chat/reducer";

describe("chat reducer text deltas", () => {
  // Feature: genie-web-ui, Property 9: Text deltas concatenate
  // **Validates: Requirements 7.3**
  it("last text part equals the concatenation of consecutive text_delta values", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { minLength: 1, maxLength: 30 }),
        fc.boolean(),
        (deltas, withPriorPart) => {
          let state: ChatState = chatReducer(initialChatState, {
            type: "USER_SENT",
            id: "u1",
            genieId: "g1",
            text: "hi",
          });
          if (withPriorPart) {
            state = chatReducer(state, {
              type: "STREAM_EVENT",
              event: { event: "order", data: { order_id: "o1" } } as never,
            });
          }
          for (const text of deltas) {
            state = chatReducer(state, {
              type: "STREAM_EVENT",
              event: { event: "text_delta", data: { text } } as never,
            });
          }
          const turn = state.messages[state.messages.length - 1];
          expect(turn.role).toBe("genie");
          if (turn.role !== "genie") return;
          const last = turn.parts[turn.parts.length - 1];
          expect(last.kind).toBe("text");
          if (last.kind !== "text") return;
          expect(last.text).toBe(deltas.join(""));
          expect(turn.parts.filter((p) => p.kind === "text")).toHaveLength(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
