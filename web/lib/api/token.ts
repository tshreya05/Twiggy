const KEY = "genie.token";

let memory: string | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const tokenStore = {
  get(): string | null {
    if (memory) return memory;
    const stored = storage()?.getItem(KEY) ?? null;
    if (stored) memory = stored;
    return stored;
  },
  set(token: string): void {
    memory = token;
    try {
      storage()?.setItem(KEY, token);
    } catch {
      /* storage unavailable: memory only */
    }
  },
  clear(): void {
    memory = null;
    try {
      storage()?.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

export function handleUnauthorized(): void {
  tokenStore.clear();
  unauthorizedHandler?.();
}
