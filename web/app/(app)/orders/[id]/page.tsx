"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Page } from "@/components/layout/Page";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { Price } from "@/components/food/Price";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import type { OrderView } from "@/lib/api/types";
import { formatReceiptDate, orderCode } from "@/lib/receipt";
import { liveOrders, useLiveOrder } from "@/lib/state/liveOrders";

type Load =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "ready"; order: OrderView };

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
        if (err instanceof ApiError && err.status === 404)
          setLoad({ state: "missing" });
        else if (err instanceof ApiError && err.kind === "unauthorized") return;
        else
          setLoad({
            state: "error",
            message:
              err instanceof ApiError
                ? err.message
                : "Something went wrong. Please try again.",
          });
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
      setMessage(
        err instanceof ApiError
          ? err.message
          : "Could not cancel the order. Please try again.",
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <Page
      title={order ? order.restaurant_name : "Order"}
      subtitle={
        order
          ? [orderCode(order.order_id), formatReceiptDate(order.placed_at), order.ordered_for && `For ${order.ordered_for}`]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
      back={{ href: "/orders", label: "All orders" }}
    >
      {load.state === "loading" && !order && <Skeleton lines={5} />}
      {load.state === "missing" && !order && (
        <p className="text-ink">We could not find that order.</p>
      )}
      {load.state === "error" && !order && (
        <Notice tone="error">{load.message}</Notice>
      )}
      {order && (
        <>
          <OrderTimeline order={order} orientation="vertical" />
          {notice && <Notice className="mt-2">{notice}</Notice>}

          <Label as="h2" className="mt-8 block">
            ITEMS
          </Label>
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {order.items.map((l) => (
              <li
                key={l.dish_id}
                className="flex items-baseline justify-between gap-4 py-2 text-[15px]"
              >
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
          {order.delivery_address && <p className="mt-2 text-[13px] text-ink-2">Deliver to {order.delivery_address}</p>}

          {order.cancellable && (
            <Button
              variant="ghost"
              className="mt-6"
              onClick={cancel}
              disabled={cancelling}
            >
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
    </Page>
  );
}
