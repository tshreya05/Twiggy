"use client";

import { useEffect, useRef, useState } from "react";
import { OrderTimeline, formatTime } from "@/components/orders/OrderTimeline";
import { Price } from "@/components/food/Price";
import type { OrderView } from "@/lib/api/types";
import {
  COUNT_MS, PRINT_MS, ROW_STEP_MS, STATUS_PILL, countStartMs, deliveredAt, formatReceiptDate, hasPrinted,
  markPrinted, minutesRemaining, orderCode, paymentLine, prefersReducedMotion, stampFor,
} from "@/lib/receipt";

export interface OrderReceiptProps {
  order: OrderView;
  /** Shown when the order doesn't carry its own: the profile address, or the city when there is none. */
  address?: string | null;
}

/** Total that counts up from 0 once, with tabular numbers so the width holds. */
function useCountUp(target: number, animate: boolean, delayMs: number): number {
  const [value, setValue] = useState(animate ? 0 : target);
  useEffect(() => {
    if (!animate) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = setTimeout(() => {
      const t0 = performance.now();
      const tick = () => {
        const p = Math.min(1, Math.max(0, (performance.now() - t0) / COUNT_MS));
        setValue(Math.round(target * p));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(raf);
    };
  }, [target, animate, delayMs]);
  return animate ? value : target;
}

/** The printed-bill view of one order. Use `key={order.order_id}` so each order prints once. */
export function OrderReceipt({ order, address }: OrderReceiptProps) {
  // Decided once per mounted receipt. Marked as printed in an effect, so strict mode stays harmless.
  const [animate] = useState(() => !prefersReducedMotion() && !hasPrinted(order.order_id));
  useEffect(() => {
    markPrinted(order.order_id);
  }, [order.order_id]);

  const rows = order.items.length;
  const countStart = countStartMs(rows);
  const total = useCountUp(order.total_inr, animate, countStart);
  const stampDelay = countStart + COUNT_MS;

  // Brief saffron tint on the pill after a status change.
  const prevStatus = useRef(order.status);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (prevStatus.current === order.status) return;
    prevStatus.current = order.status;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 200);
    return () => clearTimeout(t);
  }, [order.status]);

  const terminal = order.status === "DELIVERED" || order.status === "CANCELLED";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (terminal) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [terminal]);

  const cancelled = order.status === "CANCELLED";
  const stamp = stampFor(order.status);
  const mins = minutesRemaining(order.placed_at, order.eta_min, now);
  const arrival = cancelled
    ? "Order cancelled"
    : order.status === "DELIVERED"
      ? `Delivered at ${formatTime(deliveredAt(order)) ?? "--:--"}`
      : mins > 0
        ? `Arrives in about ${mins} min`
        : "Arriving now";
  const stampClass = animate ? "receipt-stamp-in" : "";

  return (
    <section
      aria-label="Order receipt"
      data-print={animate ? "animating" : "static"}
      className={`mt-8 ${animate ? "receipt-print" : ""}`}
      style={animate ? ({ "--print-ms": `${PRINT_MS}ms` } as React.CSSProperties) : undefined}
    >
      <div className="relative rounded-t-sm border border-b-0 border-rule bg-paper-2 px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[20px] leading-tight text-ink">Receipt</h2>
          <span
            aria-live="polite"
            data-status={order.status}
            className={`rounded-sm border px-2 py-0.5 text-[12px] transition-colors duration-200 ${
              cancelled ? "border-chili text-chili" : "border-rule text-ink"
            } ${flash ? "bg-saffron-tint" : "bg-paper"}`}
          >
            {STATUS_PILL[order.status]}
          </span>
        </div>
        <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-[12px] text-ink-2">
          <span className="font-mono text-ink">{orderCode(order.order_id)}</span>
          <span className="tabular-nums">{formatReceiptDate(order.placed_at)}</span>
        </p>

        <div className="mt-3 border-t border-dashed border-rule pt-3">
          <p className="font-display text-[18px] leading-snug text-ink">{order.restaurant_name}</p>
          <table className="mt-2 w-full border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-ink-2">
                <th scope="col" className="label pb-1 font-normal">Item</th>
                <th scope="col" className="label pb-1 text-right font-normal">Qty</th>
                <th scope="col" className="label pb-1 text-right font-normal">Price</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it, i) => (
                <tr
                  key={it.dish_id}
                  className={animate ? "receipt-row" : ""}
                  style={animate ? ({ "--d": `${PRINT_MS + i * ROW_STEP_MS}ms` } as React.CSSProperties) : undefined}
                >
                  <td className="py-0.5 pr-2 text-ink">{it.name}</td>
                  <td className="py-0.5 text-right tabular-nums text-ink-2">{it.quantity}</td>
                  <td className="py-0.5 pl-2 text-right text-ink">
                    <Price value={it.line_total_inr} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="@container mt-3 border-t border-dashed border-rule pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[22px] leading-tight text-ink">Total</span>
            <Price
              value={total}
              className={`order-last font-display text-[22px] leading-tight ${cancelled ? "text-ink-2 line-through" : "text-ink"}`}
            />
            {/* Decoration in its own space, so it never covers a price; shown before the total. The status pill says the same thing. */}
            <span
              aria-hidden="true"
              data-stamp={stamp}
              className={`pointer-events-none hidden shrink-0 -rotate-6 whitespace-nowrap @min-[17rem]:block select-none rounded-sm border-2 border-chili px-2 py-0.5 font-mono text-[13px] font-medium uppercase tracking-widest text-chili opacity-85 ${stampClass}`}
              style={animate ? ({ "--d": `${stampDelay}ms` } as React.CSSProperties) : undefined}
            >
              {stamp}
            </span>
          </div>
          <p className="mt-2 text-[13px] text-ink">{paymentLine(order.status, order.total_inr)}</p>
          <p className="mt-1 text-[12px] text-ink-2">No delivery fee or taxes in this demo.</p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-4 text-[13px] leading-snug">
          <p className="text-ink">{arrival}</p>
          <p className="text-ink-2">
            <span className="label block">Deliver to</span>
            {order.ordered_for && <span className="block text-ink">{order.ordered_for}</span>}
            {order.delivery_address || address || "\u2014"}
          </p>
        </div>

        <OrderTimeline order={order} orientation="horizontal" className="mt-4" />
      </div>
      <div className="receipt-tear" aria-hidden="true" />
    </section>
  );
}