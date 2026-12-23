import Link from "next/link";
import { Price } from "@/components/food/Price";
import type { OrderStatus, OrderView } from "@/lib/api/types";
import { reorderPrompt } from "@/lib/validate";

const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function orderDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function itemsSummary(order: OrderView): string {
  return order.items.map((l) => `${l.quantity} × ${l.name}`).join(", ");
}

export function reorderHref(restaurantName: string): string {
  return `/?draft=${encodeURIComponent(reorderPrompt(restaurantName))}`;
}

/**
 * The row is made clickable with a "stretched link" on the restaurant name (its ::after covers the row).
 * The Reorder link is a sibling above it, so anchors are never nested.
 */
const STRETCH = "after:absolute after:inset-0 after:content-['']";

/** "Reorder" uses the past orders of the person being ordered for (`personId`), so it shows on theirs only. */
export function OrdersTable({ orders, personId = "me" }: { orders: OrderView[]; personId?: string }) {
  const canReorder = (o: OrderView) => (o.person_id ?? "me") === personId;
  return (
    <>
      <table className="hidden w-full border-collapse text-left text-[15px] md:table">
        <thead>
          <tr className="border-b border-rule">
            {["DATE", "RESTAURANT", "ITEMS", "TOTAL", "STATUS", ""].map((h, i) => (
              <th key={i} scope="col" className="label px-3 py-2 font-normal">
                {h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.order_id} className="relative border-b border-rule hover:bg-paper-2">
              <td className="whitespace-nowrap px-3 py-3 text-ink-2">{orderDate(o.placed_at)}</td>
              <td className="px-3 py-3">
                <Link href={`/orders/${o.order_id}`} className={`font-display text-[18px] text-ink ${STRETCH}`}>
                  {o.restaurant_name}
                </Link>
                {o.ordered_for && <p className="text-[13px] text-ink-2">For {o.ordered_for}</p>}
              </td>
              <td className="max-w-[20rem] truncate px-3 py-3 text-ink-2">{itemsSummary(o)}</td>
              <td className="px-3 py-3">
                <Price value={o.total_inr} />
              </td>
              <td className="px-3 py-3 text-ink-2">{STATUS_LABEL[o.status]}</td>
              <td className="px-3 py-3 text-right">
                {canReorder(o) && (
                  <Link
                    href={reorderHref(o.restaurant_name)}
                    className="relative z-10 inline-flex min-h-10 items-center px-2 text-chili hover:underline"
                  >
                    Reorder
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-rule border-y border-rule md:hidden">
        {orders.map((o) => (
          <li key={o.order_id} className="relative py-3">
            <p className="text-[13px] text-ink-2">
              {orderDate(o.placed_at)} · {STATUS_LABEL[o.status]}
              {o.ordered_for && ` · For ${o.ordered_for}`}
            </p>
            <Link href={`/orders/${o.order_id}`} className={`font-display text-[18px] text-ink ${STRETCH}`}>
              {o.restaurant_name}
            </Link>
            <p className="mt-1 text-[14px] text-ink-2">{itemsSummary(o)}</p>
            <div className="mt-1 flex items-center justify-between">
              <Price value={o.total_inr} />
              {canReorder(o) && (
                <Link
                  href={reorderHref(o.restaurant_name)}
                  className="relative z-10 inline-flex min-h-10 items-center px-2 text-chili hover:underline"
                >
                  Reorder
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
