import { beforeEach, describe, expect, it } from "vitest";
import { MockApi } from "@/lib/api/mock";
import type { ChatEvent } from "@/lib/api/client";
import { matchIntent } from "@/lib/api/mock/intents";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";

const fast = { wordMs: 0, toolMinMs: 0, toolMaxMs: 0, sleep: async () => {} };

async function run(message: string): Promise<ChatEvent[]> {
  const api = new MockApi(fast);
  const out: ChatEvent[] = [];
  for await (const e of api.chat({ conversation_id: null, message }, new AbortController().signal)) out.push(e);
  return out;
}

const text = (events: ChatEvent[]) =>
  events.filter((e) => e.event === "text_delta").map((e) => (e.data as { text: string }).text).join("");

// Validates: Requirements 19.4, 19.5, 19.7, 19.15, 6.2
describe("mock chat scripts", () => {
  beforeEach(() => {
    localStorage.clear();
    tokenStore.set("mock.test");
  });

  it("spicy flow: event order, and every tool_start has a matching tool_end", async () => {
    const events = await run("Something spicy under ₹300, quick");
    const kinds = events.map((e) => e.event);
    expect(kinds[0]).toBe("conversation");
    expect(kinds[kinds.length - 1]).toBe("done");

    const firstOf = (k: ChatEvent["event"]) => kinds.indexOf(k);
    expect(firstOf("tool_start")).toBeGreaterThan(firstOf("text_delta"));
    expect(firstOf("restaurants")).toBeGreaterThan(firstOf("tool_end"));
    expect(firstOf("dishes")).toBeGreaterThan(firstOf("restaurants"));
    expect(firstOf("cart")).toBeGreaterThan(firstOf("dishes"));
    expect(kinds.lastIndexOf("text_delta")).toBeGreaterThan(firstOf("cart"));

    const starts = events.filter((e) => e.event === "tool_start").map((e) => (e.data as { call_id: string }).call_id);
    const ends = events.filter((e) => e.event === "tool_end").map((e) => (e.data as { call_id: string }).call_id);
    expect(starts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(starts).size).toBe(starts.length);
    expect([...ends].sort()).toEqual([...starts].sort());
    for (const id of starts) {
      expect(kinds[0]).toBe("conversation");
      const s = events.findIndex((e) => e.event === "tool_start" && (e.data as { call_id: string }).call_id === id);
      const t = events.findIndex((e) => e.event === "tool_end" && (e.data as { call_id: string }).call_id === id);
      expect(t).toBeGreaterThan(s);
    }
  });

  it("peanut flow reports the exact allergen error", async () => {
    const events = await run("Add the peanut chutney dosa");
    const end = events.find((e) => e.event === "tool_end")?.data as { ok: boolean; error?: string };
    expect(end.ok).toBe(false);
    expect(end.error).toBe("ALLERGEN: 'Peanut Chikki' contains peanut, which you are allergic to");
  });

  it("keeps a space between sentences streamed around tool calls", async () => {
    for (const msg of ["Something spicy under ₹300, quick", "Dinner for two, no dairy", "Add the peanut chikki"]) {
      localStorage.clear();
      const joined = text(await run(msg));
      expect(joined).not.toMatch(/[.!?][A-Z]/);
      expect(joined.trim().length).toBeGreaterThan(0);
    }
  });

  it('"spicy, no peanuts" selects spicy', () => {
    expect(matchIntent("spicy, no peanuts")).toBe("spicy");
  });

  it.each([
    ["Something spicy under ₹300, quick", "spicy"],
    ["My usual from last week", "usual"],
    ["Dinner for two, no dairy", "dinner"],
  ])("suggestion %j selects %s and does not fall back", async (msg, intent) => {
    expect(matchIntent(msg)).toBe(intent);
    expect(text(await run(msg))).not.toContain("I can help you find food");
  });

  it('"Track my order" selects track', () => {
    expect(matchIntent("Track my order")).toBe("track");
  });

  it('"make it two" with an empty cart falls back', async () => {
    const state = loadState();
    state.cart = { restaurant_id: null, lines: [], lastChanged: null };
    saveState(state);
    const events = await run("make it two");
    expect(matchIntent("make it two")).toBe("two");
    expect(text(events)).toContain("Your cart is empty right now.");
    expect(text(events)).toContain("I can help you find food");
    expect(events.some((e) => e.event === "tool_start")).toBe(false);
  });
});
