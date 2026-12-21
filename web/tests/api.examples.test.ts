import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGES } from "@/lib/api/errors";
import { request } from "@/lib/api/http";
import { useMockFromEnv } from "@/lib/api/index";
import { setUnauthorizedHandler, tokenStore } from "@/lib/api/token";

describe("useMockFromEnv (Requirements 4.3, 4.4)", () => {
  it("is true for '1', undefined and empty string", () => {
    expect(useMockFromEnv("1")).toBe(true);
    expect(useMockFromEnv(undefined)).toBe(true);
    expect(useMockFromEnv("")).toBe(true);
  });
  it("is false for '0'", () => {
    expect(useMockFromEnv("0")).toBe(false);
  });
});

describe("http request error mapping", () => {
  beforeEach(() => {
    tokenStore.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.clear();
    setUnauthorizedHandler(() => {});
  });

  it("401 clears the token and calls the handler (Requirement 4.10)", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    tokenStore.set("abc");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));

    await expect(request("GET", "/api/me")).rejects.toMatchObject({ kind: "unauthorized", status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("rejected fetch maps to the offline message (Requirement 4.11)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(request("GET", "/api/me")).rejects.toMatchObject({
      kind: "network",
      message: MESSAGES.network,
    });
  });
});
