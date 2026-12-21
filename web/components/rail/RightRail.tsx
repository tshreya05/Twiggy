"use client";

import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { useGenie } from "@/lib/state/GenieProvider";
import { useLiveOrder } from "@/lib/state/liveOrders";
import { CartPanel } from "./CartPanel";

function LatestOrder({ orderId }: { orderId: string }) {
  const { order, notice } = useLiveOrder(orderId);
  if (!order) return null;
  return (
    <section aria-label="Latest order" className="mt-8 border-t border-rule pt-4">
      <Label>LATEST ORDER · {order.restaurant_name}</Label>
      <OrderTimeline order={order} orientation="horizontal" className="mt-3" />
      {notice && <Notice className="mt-2">{notice}</Notice>}
    </section>
  );
}

/** Right rail content: the cart, then the latest order. Used in the desktop aside and the mobile sheet. */
export function RightRail() {
  const { latestOrderId } = useGenie();
  return (
    <>
      <CartPanel />
      {latestOrderId && <LatestOrder orderId={latestOrderId} />}
    </>
  );
}
