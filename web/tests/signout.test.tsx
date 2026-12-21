import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadState, saveState } from "@/lib/api/mock/store";
import { tokenStore } from "@/lib/api/token";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { RequireAuth } from "@/components/auth/RequireAuth";
import { TopBar } from "@/components/TopBar";
import { GenieProvider } from "@/lib/state/GenieProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;

function mount(ui: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

async function until(check: () => boolean) {
  await vi.waitFor(() => expect(check()).toBe(true), { timeout: 3000 });
}

function Protected() {
  return (
    <RequireAuth>
      <GenieProvider>
        <TopBar />
        <p>protected content</p>
      </GenieProvider>
    </RequireAuth>
  );
}

beforeEach(() => {
  localStorage.clear();
  replace.mockClear();
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

// Validates: sign out clears the session and protected pages then redirect to /login
describe("sign out", () => {
  it("clears the token, drops the mock user, keeps saved orders, and redirects", async () => {
    tokenStore.set("signed.in");
    const state = loadState();
    state.users = { "asha@example.com": { name: "Asha", password_len: 8 } };
    state.cart = { restaurant_id: "R035", lines: [{ dish_id: "D0853", quantity: 2 }], lastChanged: "D0853" };
    saveState(state);
    const orderCount = state.orders.length;

    mount(<Protected />);
    await until(() => [...host.querySelectorAll("button")].some((b) => b.textContent === "Sign out"));
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "Sign out")!;
    act(() => button.click());

    expect(tokenStore.get()).toBeNull();
    expect(localStorage.getItem("genie.token")).toBeNull();
    expect(replace).toHaveBeenCalledWith("/login");

    const after = loadState();
    expect(after.users).toEqual({});
    expect(after.cart.lines).toEqual([]);
    expect(after.preview).toBeNull();
    expect(after.conversation_id).toBeNull();
    expect(after.orders).toHaveLength(orderCount);
  });

  it("redirects a protected page to /login after sign out", async () => {
    tokenStore.set("signed.in");
    mount(<Protected />);
    await until(() => host.textContent?.includes("protected content") === true);
    expect(replace).not.toHaveBeenCalledWith("/login");

    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "Sign out")!;
    act(() => button.click());
    act(() => root!.unmount());
    host.remove();
    replace.mockClear();

    mount(<Protected />);
    await until(() => replace.mock.calls.some((c) => c[0] === "/login"));
    expect(host.textContent).not.toContain("protected content");
  });
});
