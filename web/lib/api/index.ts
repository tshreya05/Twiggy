import type { ApiClient } from "./client";
import { HttpApi } from "./http";
import { MockApi } from "./mock";

/** Mock is the default: unset, empty or "1" selects it. */
export function useMockFromEnv(value: string | undefined): boolean {
  return value === undefined || value === "" || value === "1";
}

let instance: ApiClient | null = null;

export function getApi(): ApiClient {
  if (!instance) {
    // useMockFromEnv is a plain function, not a React hook (name fixed by the spec).
    // eslint-disable-next-line react-hooks/rules-of-hooks
    instance = useMockFromEnv(process.env.NEXT_PUBLIC_USE_MOCK) ? new MockApi() : new HttpApi();
  }
  return instance;
}
