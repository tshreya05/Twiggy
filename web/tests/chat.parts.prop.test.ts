import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chatReducer, initialChatState, type ChatState, type Part } from "@/lib/chat/reducer";
import type { ChatEvent } from "@/lib/api/client";

// Feature: genie-web-ui, Property 11: Parts keep arrival order
// Validates: Requirements 7.6, 7.7, 7.9, 7.10

type Ev = Extract<ChatEvent, { event: "text_delta" | "restaurants" | "dishes" | "preview_ready" | "order" }>;

const evArb: fc.Arbitrary<Ev> = fc.oneof(
  { weight: 3, arbitrary: fc.string({ minLength: 1, maxLength: 6 }).map((text) => ({ event: "text_delta", data: { text } }) as Ev) },
  fc.nat(99).map((n) => ({ event: "restaurants", data: { restaurants: [{ restaurant_id: `r${n}` }] } }) as unknown as Ev),
  fc.nat(99).map((n) => ({ event: "dishes", data: { restaurant_id: `r${n}`, restaurant_name: `N${n}`, dishes: [] } }) as unknown as Ev),
  fc.nat(99).map((n) => ({ event: "preview_ready", data: { confirmation_id: `c${n}` } }) as unknown as Ev),
  fc.nat(99).map((n) => ({ event: "order", data: { order_id: `o${n}` } }) as unknown as Ev),
);

function expected(events: Ev[]): Part[] {
  const out: Part[] = [];
  for (const ev of events) {
    const last = out[out.length - 1];
    switch (ev.event) {
      case "text_delta":
        if (last && last.kind === "text") last.text += ev.data.text;
        else out.push({ kind: "text", text: ev.data.text });
        break;
      case "restaurants":
        out.push({ kind: "restaurants", restaurants: ev.data.restaurants });
        break;
      case "dishes":
        out.push({ kind: "dishes", restaurant_id: ev.data.restaurant_id, restaurant_name: ev.data.restaurant_name, dishes: ev.data.dishes });
        break;
      case "preview_ready":
        out.push({ kind: "preview", preview: ev.data });
        break;
      case "order":
        out.push({ kind: "order", order_id: ev.data.order_id });
        break;
    }
  }
  return out;
}

describe("Property 11: Parts keep arrival order", () => {
  it("lists block events in arrival order with each text run merged into one part", () => {
    fc.assert(
      fc.property(fc.array(evArb, { maxLength: 30 }), (events) => {
        let s: ChatState = chatReducer(initialChatState, { type: "USER_SENT", id: "u", genieId: "g", text: "hi" });
        for (const event of events) s = chatReducer(s, { type: "STREAM_EVENT", event });
        const turn = s.messages[s.messages.length - 1];
        if (turn.role !== "genie") throw new Error("expected genie turn");
        expect(turn.parts).toEqual(expected(events));
        // no two adjacent text parts
        for (let i = 1; i < turn.parts.length; i++) {
          expect(turn.parts[i].kind === "text" && turn.parts[i - 1].kind === "text").toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });
});
