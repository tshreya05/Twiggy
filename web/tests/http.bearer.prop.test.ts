import { afterEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { HttpApi } from "../lib/api/http";
import { tokenStore } from "../lib/api/token";

// Feature: genie-web-ui, Property 3: Bearer header on every request
describe("Property 3: Bearer header on every request", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.clear();
  });

  const profile = { name: "A", diet: "veg", allergens: [], budget_inr: 500, city: "Pune" } as never;
  const calls: Array<[string, (api: HttpApi) => Promise<unknown>]> = [
    ["signup", (a) => a.signup({ email: "a@b.c", password: "secret1", name: "A" })],
    ["login", (a) => a.login({ email: "a@b.c", password: "secret1" })],
    ["getMe", (a) => a.getMe()],
    ["updateMe", (a) => a.updateMe(profile)],
    ["getCart", (a) => a.getCart()],
    ["updateCartItem", (a) => a.updateCartItem({ dish_id: "d1", quantity: 1, mode: "increment" })],
    ["listOrders", (a) => a.listOrders()],
    ["getOrder", (a) => a.getOrder("o1")],
    ["cancelOrder", (a) => a.cancelOrder("o1")],
    [
      "followOrder",
      async (a) => {
        const ctrl = new AbortController();
        for await (const _ of a.followOrder("o1", ctrl.signal)) void _;
      },
    ],
    [
      "chat",
      async (a) => {
        const ctrl = new AbortController();
        for await (const _ of a.chat({ conversation_id: null, message: "hi" }, ctrl.signal)) void _;
      },
    ],
  ];

  it("sends exactly one Authorization header 'Bearer <token>' for REST methods, order events and chat", async () => {
    /** **Validates: Requirements 4.7, 14.9** */
    const token = fc.string({ minLength: 1, maxLength: 60 }).filter((s) => /^[\x21-\x7e]+$/.test(s));
    await fc.assert(
      fc.asyncProperty(token, fc.constantFrom(...calls), async (tok, [, call]) => {
        tokenStore.set(tok);
        const seen: Array<Record<string, string> | undefined> = [];
        vi.stubGlobal(
          "fetch",
          vi.fn(async (_url: string, init?: RequestInit) => {
            seen.push(init?.headers as Record<string, string>);
            const enc = new TextEncoder().encode("event: done\ndata: {}\n\n");
            const body = new ReadableStream<Uint8Array>({
              start(c) {
                c.enqueue(enc);
                c.close();
              },
            });
            return new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
          }),
        );
        await call(new HttpApi()).catch(() => undefined);
        expect(seen).toHaveLength(1);
        const keys = Object.keys(seen[0] ?? {}).filter((k) => k.toLowerCase() === "authorization");
        expect(keys).toHaveLength(1);
        expect(new Headers(seen[0]).get("authorization")).toBe(`Bearer ${tok}`);
      }),
      { numRuns: 100 },
    );
  });
});
