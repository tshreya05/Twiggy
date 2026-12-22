import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuDish, RestaurantSummary } from "@/lib/api/types";
import type { Message, Part } from "@/lib/chat/reducer";
import { groupParts, replyFirst } from "@/lib/chat/group";
import { followTo } from "@/lib/scroll";

vi.mock("@/components/blocks/RestaurantList", () => ({
  RestaurantList: () => <div>THE LIST</div>,
  RestaurantMenu: () => <div>A MENU</div>,
}));
vi.mock("@/components/blocks/PreviewCard", () => ({ PreviewCard: () => <div>THE PREVIEW</div> }));
import { GenieTurn } from "@/components/chat/GenieTurn";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function shown(parts: Part[], status: "streaming" | "done") {
  const host = document.createElement("div");
  const root = createRoot(host);
  const message = { role: "genie", id: "g", steps: [], parts, status } as Extract<Message, { role: "genie" }>;
  act(() => root.render(<GenieTurn message={message} />));
  const out = host.textContent ?? "";
  act(() => root.unmount());
  return out;
}

const list: Part = { kind: "restaurants", restaurants: [{ restaurant_id: "R1", name: "One" } as RestaurantSummary] };
const menu: Part = { kind: "dishes", restaurant_id: "R2", restaurant_name: "X", dishes: [{ dish_id: "D1" } as MenuDish] };
const preview = { kind: "preview", preview: {} } as Part;

it("puts the reply first, then the order, then the food", () => {
  const out = shown([list, menu, preview, { kind: "text", text: "Shall I add Idli Sambar?" }], "done");
  const at = ["Shall I add", "THE PREVIEW", "THE LIST", "A MENU"].map((s) => out.indexOf(s));
  expect(at.every((n) => n >= 0)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
});

it("says a reply is on its way while only the food has arrived", () => {
  expect(shown([list], "streaming")).toContain("Genie is writing a reply");
  expect(shown([list, { kind: "text", text: "Try this." }], "streaming")).not.toContain("is writing");
  expect(shown([list], "done")).not.toContain("is writing");
});

describe("a slow reply", () => {
  type Genie = Extract<Message, { role: "genie" }>;
  const text: Part = { kind: "text", text: "Try this." };
  const host = document.createElement("div");
  let root: Root;
  const show = (over: Partial<Genie> = {}) =>
    act(() => root.render(<GenieTurn message={{ role: "genie", id: "g", steps: [], parts: [], status: "streaming", ...over }} />));
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it("says something at once, again after 10 seconds, and offers a way out after 30", () => {
    show();
    expect(host.textContent).toContain("Genie is thinking");
    wait(9_000);
    show({ parts: [list] }); // food arriving doesn't restart the clock: the user is still waiting for an answer
    expect(host.textContent).toContain("Genie is writing a reply");
    wait(1_000);
    expect(host.textContent).toContain("Still working on it");
    expect(host.querySelector("a")).toBeNull();
    wait(20_000);
    expect(host.textContent).toContain("much slower than usual");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/browse");
  });

  it("goes away when the words arrive, and returns only if they stall", () => {
    show();
    wait(12_000);
    show({ parts: [text] });
    expect(host.textContent).not.toContain("Still working");
    wait(9_000);
    show({ parts: [{ kind: "text", text: "Try this. Or" }] });
    wait(9_000);
    expect(host.textContent).not.toContain("Still working");
    wait(1_000);
    expect(host.textContent).toContain("Still working on it");
  });

  it("never shows once the turn has ended", () => {
    for (const status of ["done", "stopped", "error"] as const) {
      show();
      wait(31_000);
      show({ status });
      expect(host.textContent).not.toMatch(/Still working|thinking/);
      wait(60_000);
      expect(host.textContent).not.toMatch(/Still working|thinking/);
    }
  });
});

it("follows new content only until the user's message is at the top", () => {
  expect(followTo(100, 600, 500)).toBe(0); // everything fits
  expect(followTo(900, 600, 1200)).toBe(600); // still room: stay at the bottom
  expect(followTo(900, 600, 5000)).toBe(884); // a long list: the message stays in view
});

it("lists the restaurant the reply recommends first", () => {
  const rs = ["Green Cafe 77", "Masala Express 107", "Tadka Junction 29"].map((name) => ({ restaurant_id: name, name }) as RestaurantSummary);
  const blocks = replyFirst(groupParts([{ kind: "restaurants", restaurants: rs }, { kind: "text", text: "Idli from Tadka Junction 29, or noodles from Masala Express 107?" }]));
  const food = blocks[1] as Extract<(typeof blocks)[number], { kind: "restaurants" }>;
  expect(food.entries.map((e) => e.restaurant.name)).toEqual(["Tadka Junction 29", "Masala Express 107", "Green Cafe 77"]);
});
