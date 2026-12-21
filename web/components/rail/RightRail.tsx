"use client";

import { OrderReceipt } from "@/components/orders/OrderReceipt";
import { Notice } from "@/components/ui/Notice";
import { useGenie } from "@/lib/state/GenieProvider";
import { useLiveOrder } from "@/lib/state/liveOrders";
import { CartPanel } from "./CartPanel";

function LatestOrder({ orderId }: { orderId: string }) {
  const { profile } = useGenie();
  const { order, notice } = useLiveOrder(orderId);
  if (!order) return null;
  return (
    <>
      <OrderReceipt key={order.order_id} order={order} address={profile?.address || profile?.city} />
      {notice && <Notice className="mt-2">{notice}</Notice>}
    </>
  );
}

/** Right rail content: the cart, then the receipt of the latest order. Used in the desktop aside and the mobile sheet. */
export function RightRail() {
  const { latestOrderId } = useGenie();
  return (
    <>
      <CartPanel />
      {latestOrderId && <LatestOrder orderId={latestOrderId} />}
    </>
  );
}