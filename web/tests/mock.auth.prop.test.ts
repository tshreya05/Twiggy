import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { MockApi } from "@/lib/api/mock";

/** Runs a call while advancing fake timers past the mock latency. */
async function settle<T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  const wrapped = p.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.advanceTimersByTimeAsync(1000);
  return wrapped;
}

describe("mock auth", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Feature: genie-web-ui, Property 27: Mock login password rule
  // **Validates: Requirements 18.6, 18.7, 18.8**
  it("login and signup succeed iff password has 6+ chars, otherwise ApiError with a message", async () => {
    const api = new MockApi();
    const email = fc.emailAddress();
    const password = fc.string({ maxLength: 12 });
    const name = fc.string({ minLength: 1, maxLength: 20 }).filter((n) => n.trim().length > 0);

    await fc.assert(
      fc.asyncProperty(email, password, name, async (e, p, n) => {
        localStorage.clear();

        const login = await settle(api.login({ email: e, password: p }));
        const signup = await settle(api.signup({ email: e, password: p, name: n }));

        for (const r of [login, signup]) {
          if (p.length >= 6) {
            expect(r.ok).toBe(true);
            if (r.ok) expect(r.value.token.length).toBeGreaterThan(0);
          } else {
            expect(r.ok).toBe(false);
            if (!r.ok) {
              expect(r.error).toBeInstanceOf(ApiError);
              expect((r.error as ApiError).message.length).toBeGreaterThan(0);
            }
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
