import fc from "fast-check";
import { beforeEach, describe, expect, it, vi } from "vitest";

async function freshStore() {
  vi.resetModules();
  return (await import("@/lib/api/token")).tokenStore;
}

describe("token storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // Feature: genie-web-ui, Property 4: Token storage round-trip
  // **Validates: Requirements 4.8, 4.10**
  it("round-trips through memory and localStorage, and clear empties both", async () => {
    const store = await freshStore();
    await fc.assert(
      fc.asyncProperty(fc.string({ minLength: 1 }), async (token) => {
        store.set(token);
        expect(store.get()).toBe(token);
        expect(localStorage.getItem("genie.token")).toBe(token);
        const fresh = await freshStore();
        expect(fresh.get()).toBe(token);

        store.clear();
        expect(store.get()).toBeNull();
        expect(localStorage.getItem("genie.token")).toBeNull();
        const freshAfter = await freshStore();
        expect(freshAfter.get()).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it("returns null when nothing is stored", async () => {
    expect((await freshStore()).get()).toBeNull();
  });
});
