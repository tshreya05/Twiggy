import type { OrderStatus, OrderView } from "@/lib/api/types";

/** The most recently placed order, only if it is not DELIVERED or CANCELLED; otherwise null. */
export function pickLatestActive(orders: OrderView[]): OrderView | null {
  let best: OrderView | null = null;
  for (const o of orders) {
    if (!best || Date.parse(o.placed_at) > Date.parse(best.placed_at)) best = o;
  }
  if (!best || best.status === "DELIVERED" || best.status === "CANCELLED") return null;
  return best;
}

export type StepState = "done" | "current" | "future" | "cancelled";

export interface TimelineStep {
  key: OrderStatus;
  label: string;
  state: StepState;
  at?: string;
}

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { key: "DELIVERED", label: "Delivered" },
];

function latestAt(o: OrderView, status: OrderStatus): string | undefined {
  for (let i = o.history.length - 1; i >= 0; i--) {
    if (o.history[i].status === status) return o.history[i].at;
  }
  return undefined;
}

function step(key: OrderStatus, label: string, state: StepState, o: OrderView): TimelineStep {
  const at = latestAt(o, key);
  return at === undefined ? { key, label, state } : { key, label, state, at };
}

export function timelineSteps(o: OrderView): TimelineStep[] {
  if (o.status === "CANCELLED") {
    const out: TimelineStep[] = [];
    for (const s of STEPS) {
      if (o.history.some((h) => h.status === s.key)) out.push(step(s.key, s.label, "done", o));
    }
    out.push(step("CANCELLED", "Cancelled", "cancelled", o));
    return out;
  }
  const idx = STEPS.findIndex((s) => s.key === o.status);
  return STEPS.map((s, i) => {
    let state: StepState;
    if (i < idx) state = "done";
    else if (i === idx) state = o.status === "DELIVERED" ? "done" : "current";
    else state = "future";
    return step(s.key, s.label, state, o);
  });
}

