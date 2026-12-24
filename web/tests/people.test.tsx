import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { TopBar } from "@/components/TopBar";
import { ProfileCards } from "@/components/profile/ProfileCards";
import { OrdersTable } from "@/components/orders/OrdersTable";
import { getApi } from "@/lib/api";
import { resetState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";
import type { OrderView } from "@/lib/api/types";
import { GenieProvider, useGenie, type GenieContextValue } from "@/lib/state/GenieProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MUM = { name: "Mum", city: "Chennai", address: "5 Beach Road", diet: "veg" as const, allergens: ["dairy"], default_budget_inr: 700 };

let root: Root;
let host: HTMLElement;
let genie: GenieContextValue;

function Probe() {
  genie = useGenie();
  return null;
}
/** As on the profile page: a fresh set of cards for each person. */
function Cards() {
  return <ProfileCards key={useGenie().profile?.person_id ?? "me"} />;
}
async function changeCity(city: string) {
  await until(() => !!button("Delivery"));
  await click(button("Delivery"));
  await click(host.querySelector(`input[value="${city}"]`)!);
  await click(button("Save"));
  await until(() => !!button("moved"));
}
async function mount(ui: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(ui));
}
async function until(check: () => boolean) {
  for (let i = 0; i < 130 && !check(); i++) await act(() => new Promise((r) => setTimeout(r, 30)));
  expect(check()).toBe(true);
}
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const click = (el: Element) => act(async () => (el as HTMLElement).click());

beforeEach(() => {
  localStorage.clear();
  resetState();
  tokenStore.set("t");
});
afterEach(async () => {
  // A cart refresh may still be on its way (the mock takes up to 350 ms); it must not land after the test environment is gone.
  await act(() => new Promise<void>((r) => setTimeout(r, 400)));
  await act(async () => root.unmount());
  host.remove();
});

describe("ordering for someone else", () => {
  it("switches only through a new address, warns about the cart, and keeps one chat per person", async () => {
    await getApi().addPerson(MUM);
    await getApi().selectPerson("me");
    await getApi().updateCartItem({ dish_id: "D2208", quantity: 2, mode: "set" });
    await mount(
      <GenieProvider>
        <TopBar />
        <Cards />
        <Probe />
      </GenieProvider>,
    );
    await until(() => genie.cart.view?.items.length === 1 && host.textContent!.includes("Ordering for me"));
    act(() => genie.send("hello"));
    await until(() => genie.chat.messages.length === 2 && !genie.chat.streaming);
    const mine = genie.chat;

    expect(button("Change person")).toBeUndefined();
    await changeCity("Chennai");
    expect(host.textContent).toContain("empties your cart (2 items)");
    expect(genie.profile?.ordering_for ?? null).toBeNull();
    await click(button("It's for Mum"));
    await until(() => host.textContent!.includes("Ordering for Mum · Chennai"));
    expect(genie.chat.messages).toEqual([]);
    expect(genie.chat.conversationId).toBeNull();
    await until(() => genie.cart.view?.items.length === 0);

    await changeCity("Pune");
    expect(host.textContent).not.toContain("empties your cart");
    await click(button("It's for me"));
    await until(() => host.textContent!.includes("Ordering for me"));
    expect(genie.chat).toEqual(mine);
  }, 20_000); // the simulated chat types its reply out

  it("notices on focus that another tab switched person", async () => {
    await mount(
      <GenieProvider>
        <TopBar />
        <Probe />
      </GenieProvider>,
    );
    await until(() => host.textContent!.includes("Ordering for me"));
    await act(async () => void (await getApi().addPerson(MUM)));
    expect(host.textContent).toContain("Ordering for me");
    await act(async () => void window.dispatchEvent(new Event("focus")));
    await until(() => host.textContent!.includes("Ordering for Mum"));
  });
});

it("names the person on their orders and offers Reorder only for the one being ordered for", async () => {
  const [one] = await getApi().listOrders();
  const mums: OrderView = { ...one, order_id: "ord_mum", person_id: "p1", ordered_for: "Mum" };
  await mount(<OrdersTable orders={[mums]} />);
  expect(host.textContent).toContain("For Mum");
  expect(host.textContent).not.toContain("Reorder");
  await act(async () => root.render(<OrdersTable orders={[mums]} personId="p1" />));
  expect(host.textContent).toContain("Reorder");
});
