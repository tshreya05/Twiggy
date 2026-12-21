import { beforeEach, describe, expect, it } from "vitest";
import { MockApi } from "@/lib/api/mock";
import type { ChatEvent } from "@/lib/api/client";
import { loadState, resetState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import { reorderPrompt } from "@/lib/validate";

const fast = { wordMs: 0, toolMinMs: 0, toolMaxMs: 0, sleep: async () => {} };

async function run(message: string): Promise<ChatEvent[]> {
  const api = new MockApi(fast);
  const out: ChatEvent[] = [];
  for await (const e of api.chat({ conversation_id: null, message }, new AbortController().signal)) out.push(e);
  return out;
}

// Validates: Requirements 9.7, 19.3
describe("reorder", () => {
  beforeEach(() => {
    resetState();
    localStorage.clear();
    tokenStore.set("mock.test");
  });

  it("reorderPrompt builds the Composer draft", () => {
    expect(reorderPrompt("Dosa Point 35")).toBe("Reorder my Dosa Point 35 order");
  });

  it('"Reorder my Dosa Point 35 order" rebuilds the Dosa Point 35 cart', async () => {
    const state = loadState();
    const seeded = state.orders[0]!;
    const items = [
      { dish_id: "D0853", name: "Schezwan Fried Rice", quantity: 2, unit_price_inr: 272, line_total_inr: 544 },
      { dish_id: "D0851", name: "Veg Hakka Noodles", quantity: 1, unit_price_inr: 272, line_total_inr: 272 },
    ];
    state.orders.push({
      ...seeded,
      order_id: "ord_1002",
      restaurant_id: "R035",
      restaurant_name: "Dosa Point 35",
      items,
      total_inr: 816,
      // Older than the seeded order, so only the restaurant name can select it.
      placed_at: new Date(Date.parse(seeded.placed_at) - 24 * 3600 * 1000).toISOString(),
    });
    saveState(state);

    const events = await run(reorderPrompt("Dosa Point 35"));
    expect(events.some((e) => e.event === "cart")).toBe(true);
    expect(events[events.length - 1]!.event).toBe("done");

    const cart = loadState().cart;
    expect(cart.restaurant_id).toBe("R035");
    expect(cart.lines.map((l) => [l.dish_id, l.quantity])).toEqual([
      ["D0853", 2],
      ["D0851", 1],
    ]);
  });
});
