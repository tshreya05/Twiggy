import type { OrderStatus, OrderView } from "@/lib/api/types";
import { formatINR } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const STATUS_PILL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** "TWG-" plus the last 6 characters of the order id, uppercased. */
export function orderCode(orderId: string): string {
  return `TWG-${orderId.slice(-6).toUpperCase()}`;
}

/** "27 Dec 2026, 7:45 PM" in the viewer's local time, or "" for an invalid timestamp. */
export function formatReceiptDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours() % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  const ap = d.getHours() < 12 ? "AM" : "PM";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${h}:${m} ${ap}`;
}

/** Whole minutes until placed_at + eta_min, never below 0. */
export function minutesRemaining(placedAt: string, etaMin: number, now: number): number {
  const placed = Date.parse(placedAt);
  if (Number.isNaN(placed)) return Math.max(0, etaMin);
  return Math.max(0, Math.ceil((placed + etaMin * 60_000 - now) / 60_000));
}

/** Cash on delivery is the only way to pay. */
export function paymentLine(status: OrderStatus, totalInr: number): string {
  if (status === "CANCELLED") return "Cancelled, so there is nothing to pay.";
  if (status === "DELIVERED") return "Cash on delivery";
  return `Pay ${formatINR(totalInr)} in cash on delivery`;
}

export type StampKind = "ORDER PLACED" | "DELIVERED" | "CANCELLED";

export function stampFor(status: OrderStatus): StampKind {
  if (status === "DELIVERED") return "DELIVERED";
  if (status === "CANCELLED") return "CANCELLED";
  return "ORDER PLACED";
}

/** Time of the latest DELIVERED history entry. */
export function deliveredAt(order: Pick<OrderView, "history">): string | undefined {
  for (let i = order.history.length - 1; i >= 0; i--) {
    if (order.history[i]!.status === "DELIVERED") return order.history[i]!.at;
  }
  return undefined;
}

// Orders whose receipt has already printed. Memory plus sessionStorage, so a reload doesn't replay it.
const printed = new Set<string>();
const KEY = "genie.receipt.printed";

function readStored(): string[] {
  try {
    const raw = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function hasPrinted(orderId: string): boolean {
  return printed.has(orderId) || readStored().includes(orderId);
}

export function markPrinted(orderId: string): void {
  printed.add(orderId);
  try {
    const all = readStored();
    if (!all.includes(orderId)) sessionStorage.setItem(KEY, JSON.stringify([...all, orderId]));
  } catch {
    /* memory only */
  }
}

/** Test helper. */
export function resetPrinted(): void {
  printed.clear();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Timing of the print effect, in ms. */
export const PRINT_MS = 700;
export const ROW_STEP_MS = 80;
export const COUNT_MS = 600;
export function countStartMs(rows: number): number {
  return PRINT_MS + rows * ROW_STEP_MS;
}