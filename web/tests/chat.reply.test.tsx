import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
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
