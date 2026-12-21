import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockApi } from "@/lib/api/mock";
import type { ApiClient, ChatEvent } from "@/lib/api/client";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import { createLiveOrders } from "@/lib/state/liveOrders";
import type { OrderView } from "@/lib/api/types";

const fast = { wordMs: 0, toolMinMs: 0, toolMaxMs: 0, sleep: async () => {} };

async function send(message: string): Promise<ChatEvent[]> {
  const api = new MockApi(fast);
  const out: ChatEvent[] = [];
  for await (const e of api.chat({ conversation_id: null, message }, new AbortController().signal)) out.push(e);
  return out;
}

const text = (events: ChatEvent[]) =>
  events.filter((e) => e.event === "text_delta").map((e) => (e.data as { text: string }).text).join("");

/** Places an order from a Dosa Point 35 cart through the mock chat. Needs real timers. */
async function placeOrder(): Promise<string> {
  const state = loadState();
  state.cart = {
    restaurant_id: "R035",
    lines: [{ dish_id: "D0853", quantity: 1 }],
    lastChanged: "D0853",
  };
  state.preview = null;
  state.orders = [];
  saveState(state);
  await send("preview");
  const events = await send("confirm");
  const ev = events.find((e) => e.event === "order");
  expect(ev).toBeDefined();
  return (ev!.data as OrderView).order_id;
}

beforeEach(() => {
  localStorage.clear();
  tokenStore.set("mock.follow");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("MockApi.followOrder", () => {
  it("reaches DELIVERED after 16 s and the stream ends", async () => {
    const id = await placeOrder();
    vi.useFakeTimers();
    const api = new MockApi(fast);
    const seen: string[] = [];
    let ended = false;
    const run = (async () => {
      for await (const o of api.followOrder(id, new AbortController().signal)) seen.push(o.status);
      ended = true;
    })();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(ended).toBe(false);
    expect(seen.at(-1)).not.toBe("DELIVERED");
    await vi.advanceTimersByTimeAsync(1_500);
    await run;
    expect(ended).toBe(true);
    expect(seen).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  });
});

describe("liveOrders", () => {
  const order = { order_id: "ord_x", status: "PLACED" } as OrderView;

  it("aborts the stream when the last subscriber unsubscribes", async () => {
    let signal: AbortSignal | undefined;
    const client = {
      async *followOrder(_id: string, s: AbortSignal) {
        signal = s;
        yield order;
        await new Promise<void>((resolve) => s.addEventListener("abort", () => resolve(), { once: true }));
      },
    } as unknown as ApiClient;
    const live = createLiveOrders(() => client, { retryDelayMs: 1 });

    const unsubA = live.subscribe("ord_x", () => {});
    const unsubB = live.subscribe("ord_x", () => {});
    await vi.waitFor(() => expect(live.get("ord_x").order).toEqual(order));
    expect(live.openStreams()).toBe(1);

    unsubA();
    expect(signal?.aborted).toBe(false);
    unsubB();
    expect(signal?.aborted).toBe(true);
    expect(live.openStreams()).toBe(0);
  });
});

describe("track intent", () => {
  it("reports the active order", async () => {
    await placeOrder();
    const events = await send("track my order");
    const order = events.find((e) => e.event === "order")?.data as OrderView | undefined;
    expect(order?.status).toBe("PLACED");
    expect(text(events)).toContain("Dosa Point 35");
    expect(text(events)).toContain("placed and waiting for the restaurant to accept it");
  });

  it("says no order is on the way when none is active", async () => {
    const state = loadState();
    state.orders = state.orders.filter((o) => o.cancelled_at === null && Date.now() - Date.parse(o.placed_at) > 60_000);
    saveState(state);
    const events = await send("where is my order");
    expect(events.some((e) => e.event === "order")).toBe(false);
    expect(text(events)).toBe("You have no order on the way right now.");
  });
});
