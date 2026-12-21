"use client";

import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { useLiveOrder } from "@/lib/state/liveOrders";

/** Live order status shown inside a Genie turn. */
export function InlineOrder({ orderId }: { orderId: string }) {
  const { order, notice } = useLiveOrder(orderId);
  if (!order) return <Skeleton lines={2} />;
  return (
    <section aria-label="Order status" className="border-t border-rule pt-3">
      <Label>ORDER · {order.restaurant_name}</Label>
      <OrderTimeline order={order} orientation="horizontal" className="mt-3" />
      {notice && <Notice className="mt-2">{notice}</Notice>}
    </section>
  );
}
