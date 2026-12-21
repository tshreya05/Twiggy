import { createSeedState, type MockState } from "./seed";

export const STORAGE_KEY = "genie.mock.v1";

let memory: MockState | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function looksValid(s: unknown): s is MockState {
  const x = s as Partial<MockState> | null;
  return !!x && typeof x === "object" && !!x.profile && !!x.cart && Array.isArray(x.cart.lines) && Array.isArray(x.orders) && !!x.users;
}

/** Loads state from localStorage, falling back to memory, then to a fresh seed. */
export function loadState(): MockState {
  const ls = storage();
  if (ls) {
    try {
      const raw = ls.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (looksValid(parsed)) {
          memory = parsed;
          return parsed;
        }
      }
    } catch {
      /* corrupt or unavailable: fall through */
    }
  }
  if (!memory) memory = createSeedState();
  return memory;
}

export function saveState(state: MockState): void {
  memory = state;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable: memory only */
  }
}

/** Sign out: keep saved mock data, but forget the signed-in user and the in-progress cart and chat. */
export function clearMockSession(): void {
  const state = loadState();
  state.users = {};
  state.cart = { restaurant_id: null, lines: [], lastChanged: null };
  state.preview = null;
  state.conversation_id = null;
  saveState(state);
}

/** Test and demo helper: discard saved state. */
export function resetState(): void {
  memory = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Simulated REST latency, 150 to 350 ms unless `ms` is given. */
export function delay(ms?: number): Promise<void> {
  const wait = ms ?? 150 + Math.random() * 200;
  return new Promise((resolve) => setTimeout(resolve, wait));
}
