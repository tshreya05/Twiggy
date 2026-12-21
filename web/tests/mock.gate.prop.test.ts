import { beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { MockApi } from "@/lib/api/mock";
import type { ChatEvent } from "@/lib/api/client";
import { parseAmount } from "@/lib/api/mock/amount";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import { formatINR } from "@/lib/format";
import type { PreviewOrder } from "@/lib/api/types";

const fast = { wordMs: 0, toolMinMs: 0, toolMaxMs: 0, sleep: async () => {} };

async function send(message: string): Promise<ChatEvent[]> {
  const api = new MockApi(fast);
  const out: ChatEvent[] = [];
  for await (const e of api.chat({ conversation_id: null, message }, new AbortController().signal)) out.push(e);
  return out;
}

const text = (events: ChatEvent[]) =>
  events.filter((e) => e.event === "text_delta").map((e) => (e.data as { text: string }).text).join("");

/** Seeds a Dosa Point 35 cart (Schezwan Fried Rice 272, Veg Hakka Noodles 409) and returns its total. */
function seedCart(masala: number, rava: number): number {
  const state = loadState();
  const lines = [{ dish_id: "D0853", quantity: masala }];
  if (rava > 0) lines.push({ dish_id: "D0852", quantity: rava });
  state.cart = { restaurant_id: "R035", lines, lastChanged: "D0853" };
  state.preview = null;
  state.orders = [];
  saveState(state);
  return masala * 272 + rava * 409;
}

async function previewFor(masala: number, rava: number): Promise<PreviewOrder> {
  seedCart(masala, rava);
  const events = await send("preview");
  const ev = events.find((e) => e.event === "preview_ready");
  expect(ev).toBeDefined();
  return ev!.data as PreviewOrder;
}

const qty = fc.record({ masala: fc.integer({ min: 1, max: 10 }), rava: fc.integer({ min: 0, max: 10 }) });
const highQty = qty.filter(({ masala, rava }) => masala * 272 + rava * 409 > 2000);

beforeEach(() => {
  localStorage.clear();
  tokenStore.set("mock.gate");
});

describe("mock chat gates", () => {
  // Feature: genie-web-ui, Property 30: High-value gate accepts only the exact total
  // **Validates: Requirements 19.11, 19.12, 19.13, 13.10**
  it("Property 30: high-value gate accepts only the exact total", async () => {
    await fc.assert(
      fc.asyncProperty(
        highQty,
        fc.oneof(fc.constant<number | null>(null), fc.integer({ min: 0, max: 5000 })),
        fc.constantFrom("plain", "comma", "rs", "rupee"),
        async ({ masala, rava }, other, style) => {
          localStorage.clear();
          const preview = await previewFor(masala, rava);
          const t = preview.total_inr;
          expect(preview.requires_extra_confirmation).toBe(true);

          const v = other ?? t;
          const num = style === "comma" ? v.toLocaleString("en-US") : String(v);
          const prefix = style === "rs" ? "Rs. " : style === "rupee" ? "\u20B9" : "";
          const message = `confirm ${prefix}${num}`;
          const events = await send(message);
          const placed = events.some((e) => e.event === "order");
          const state = loadState();

          if (parseAmount(message) === t) {
            expect(placed).toBe(true);
            expect(state.orders).toHaveLength(1);
            expect(state.orders[0].total_inr).toBe(t);
            expect(state.cart.lines).toHaveLength(0);
          } else {
            expect(placed).toBe(false);
            expect(state.orders).toHaveLength(0);
            expect(state.preview).not.toBeNull();
            expect(text(events)).toBe(
              `That doesn't match the order total of ${formatINR(t)}. Please confirm the exact amount.`,
            );
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: genie-web-ui, Property 31: Extra confirmation threshold
  // **Validates: Requirements 19.14**
  it("Property 31: requires_extra_confirmation is true exactly when total exceeds 2000", async () => {
    await fc.assert(
      fc.asyncProperty(qty, async ({ masala, rava }) => {
        localStorage.clear();
        const preview = await previewFor(masala, rava);
        expect(preview.total_inr).toBe(masala * 272 + rava * 409);
        expect(preview.requires_extra_confirmation).toBe(preview.total_inr > 2000);
      }),
      { numRuns: 100 },
    );
  });

  it("exactly 2000 does not need extra confirmation", async () => {
    // Chaat Point 23: two Fruit Custard dishes at 100 each, 10 of each.
    const state = loadState();
    state.cart = {
      restaurant_id: "R023",
      lines: [{ dish_id: "D0559", quantity: 10 }, { dish_id: "D0562", quantity: 10 }],
      lastChanged: "D0562",
    };
    state.preview = null;
    saveState(state);
    const ev = (await send("preview")).find((e) => e.event === "preview_ready");
    const preview = ev!.data as PreviewOrder;
    expect(preview.total_inr).toBe(2000);
    expect(preview.requires_extra_confirmation).toBe(false);
  });});
