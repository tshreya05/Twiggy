import { afterEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { HttpApi } from "../lib/api/http";
import { ApiError } from "../lib/api/errors";

// Feature: genie-web-ui, Property 5: Server error messages are surfaced
describe("Property 5: Server error messages are surfaced", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects with ApiError carrying the body message and status for 4xx other than 401", async () => {
    /** **Validates: Requirements 4.9** */
    const status = fc.integer({ min: 400, max: 499 }).filter((s) => s !== 401);
    const message = fc.string({ minLength: 1 }).filter((s) => s.length > 0);
    await fc.assert(
      fc.asyncProperty(status, fc.string(), message, async (st, error, msg) => {
        vi.stubGlobal(
          "fetch",
          vi.fn(async () => new Response(JSON.stringify({ error, message: msg }), {
            status: st,
            headers: { "Content-Type": "application/json" },
          })),
        );
        const err = await new HttpApi().getCart().then(
          () => null,
          (e: unknown) => e,
        );
        expect(err).toBeInstanceOf(ApiError);
        expect((err as ApiError).message).toBe(msg);
        expect((err as ApiError).status).toBe(st);
      }),
      { numRuns: 100 },
    );
  });
});
