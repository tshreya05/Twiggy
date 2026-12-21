"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getApi } from "../api";
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import type { OrderView } from "../api/types";

export const PAUSED_MESSAGE = "Live updates paused.";
const RETRY_DELAY_MS = 1000;

export interface LiveEntry {
  order: OrderView | null;
  /** True after the stream failed twice. */
  paused: boolean;
}

const EMPTY: LiveEntry = { order: null, paused: false };

export function isTerminal(o: Pick<OrderView, "status">): boolean {
  return o.status === "DELIVERED" || o.status === "CANCELLED";
}

interface Sub {
  count: number;
  controller: AbortController | null;
}

export interface LiveOrders {
  seed(order: OrderView): void;
  subscribe(id: string, listener: () => void): () => void;
  get(id: string): LiveEntry;
  /** Aborts every stream and forgets all orders (sign out). */
  reset(): void;
  /** Number of open streams, for tests. */
  openStreams(): number;
}

export function createLiveOrders(
  getClient: () => ApiClient,
  opts: { retryDelayMs?: number } = {},
): LiveOrders {
  const retryDelay = opts.retryDelayMs ?? RETRY_DELAY_MS;
  const entries = new Map<string, LiveEntry>();
  const subs = new Map<string, Sub>();
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());
  const set = (id: string, entry: LiveEntry) => {
    entries.set(id, entry);
    emit();
  };

  function stopStream(id: string) {
    const sub = subs.get(id);
    sub?.controller?.abort();
    if (sub) sub.controller = null;
  }

  function wait(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) return resolve();
      const done = () => {
        clearTimeout(t);
        signal.removeEventListener("abort", done);
        resolve();
      };
      const t = setTimeout(done, ms);
      signal.addEventListener("abort", done, { once: true });
    });
  }

  async function run(id: string, controller: AbortController) {
    const { signal } = controller;
    let failures = 0;
    while (!signal.aborted) {
      try {
        for await (const order of getClient().followOrder(id, signal)) {
          if (signal.aborted) return;
          failures = 0;
          set(id, { order, paused: false });
          if (isTerminal(order)) {
            controller.abort();
            return;
          }
        }
        // The stream ended without a terminal status. Treat it as a failure.
        if (signal.aborted) return;
        throw new ApiError("network", "Stream ended");
      } catch (err) {
        if (signal.aborted || (err instanceof ApiError && err.kind === "aborted")) return;
        if (err instanceof ApiError && err.kind === "unauthorized") return;
        failures += 1;
        if (failures > 1) {
          set(id, { order: entries.get(id)?.order ?? null, paused: true });
          return;
        }
        await wait(retryDelay, signal);
      }
    }
  }

  function startStream(id: string) {
    const sub = subs.get(id);
    if (!sub || sub.controller || sub.count === 0) return;
    const current = entries.get(id)?.order;
    if (current && isTerminal(current)) return;
    const controller = new AbortController();
    sub.controller = controller;
    void run(id, controller).finally(() => {
      if (sub.controller === controller) sub.controller = null;
    });
  }

  return {
    seed(order) {
      const prev = entries.get(order.order_id);
      set(order.order_id, { order, paused: prev?.paused && !isTerminal(order) ? prev.paused : false });
      if (isTerminal(order)) stopStream(order.order_id);
      else startStream(order.order_id);
    },
    subscribe(id, listener) {
      listeners.add(listener);
      const sub = subs.get(id) ?? { count: 0, controller: null };
      sub.count += 1;
      subs.set(id, sub);
      startStream(id);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        listeners.delete(listener);
        sub.count -= 1;
        if (sub.count <= 0) {
          stopStream(id);
          subs.delete(id);
        }
      };
    },
    get: (id) => entries.get(id) ?? EMPTY,
    reset() {
      for (const id of subs.keys()) stopStream(id);
      entries.clear();
      emit();
    },
    openStreams: () => [...subs.values()].filter((s) => s.controller).length,
  };
}

export const liveOrders: LiveOrders = createLiveOrders(() => getApi());

export interface LiveOrderState {
  order: OrderView | null;
  paused: boolean;
  /** "Live updates paused." when paused, otherwise null. */
  notice: string | null;
}

/**
 * Subscribes to one order's live status. All components that use the same id
 * share one stream. `initial` is shown until the first update arrives.
 */
export function useLiveOrder(id: string | null, initial?: OrderView | null): LiveOrderState {
  const subscribe = useCallback(
    (listener: () => void) => (id ? liveOrders.subscribe(id, listener) : () => undefined),
    [id],
  );
  const getSnapshot = useCallback(() => (id ? liveOrders.get(id) : EMPTY), [id]);
  const entry = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);

  useEffect(() => {
    if (id && initial && initial.order_id === id && !liveOrders.get(id).order) liveOrders.seed(initial);
  }, [id, initial]);

  const order = entry.order ?? (initial && initial.order_id === id ? initial : null);
  return { order, paused: entry.paused, notice: entry.paused ? PAUSED_MESSAGE : null };
}
