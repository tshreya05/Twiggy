"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { Price } from "@/components/food/Price";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import type { OrderView } from "@/lib/api/types";
import { liveOrders, useLiveOrder } from "@/lib/state/liveOrders";

type Load = { state: "loading" } | { state: "missing" } | { state: "error"; message: string } | { state: "ready"; order: OrderView };

export default function OrderPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : null;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [message, setMessage] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoad({ state: "loading" });
    getApi()
      .getOrder(id)
      .then((order) => alive && setLoad({ state: "ready", order }))
      .catch((err: unknown) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) setLoad({ state: "missing" });
        else if (err instanceof ApiError && err.kind === "unauthorized") return;
        else setLoad({ state: "error", message: err instanceof ApiError ? err.message : "Something went wrong. Please try again." });
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const initial = load.state === "ready" ? load.order : null;
  const { order, notice } = useLiveOrder(id, initial);

  async function cancel() {
    if (!order) return;
    setCancelling(true);
    try {
      const res = await getApi().cancelOrder(order.order_id);
      setMessage(res.message);
      setLoad({ state: "ready", order: res.order });
      liveOrders.seed(res.order);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not cancel the order. Please try again.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <main className="quiet-scroll h-full overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-xl">
        <Link href="/orders" className="text-[13px] text-ink-2 underline">
          All orders
        </Link>
        {load.state === "loading" && !order && <Skeleton lines={5} className="mt-6" />}
        {load.state === "missing" && !order && <p className="mt-6 text-ink">We could not find that order.</p>}
        {load.state === "error" && !order && (
          <Notice tone="error" className="mt-6">
            {load.message}
          </Notice>
        )}
        {order && (
          <>
            <h1 className="mt-6 font-display text-[28px] leading-tight text-ink">{order.restaurant_name}</h1>
            <p className="mt-1 text-[13px] text-ink-2">Order {order.order_id}</p>

            <OrderTimeline order={order} orientation="vertical" className="mt-6" />
            {notice && <Notice className="mt-2">{notice}</Notice>}

            <Label as="h2" className="mt-8 block">
              ITEMS
            </Label>
            <ul className="mt-2 divide-y divide-rule border-y border-rule">
              {order.items.map((l) => (
                <li key={l.dish_id} className="flex items-baseline justify-between gap-4 py-2 text-[15px]">
                  <span>
                    {l.quantity} × {l.name}
                  </span>
                  <Price value={l.line_total_inr} />
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-baseline justify-between font-display text-[22px] text-ink">
              <span>Total</span>
              <Price value={order.total_inr} />
            </p>

            {order.cancellable && (
              <Button variant="ghost" className="mt-6" onClick={cancel} disabled={cancelling}>
                Cancel order
              </Button>
            )}
            {message && (
              <p role="status" className="mt-3 text-[15px] text-ink">
                {message}
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
