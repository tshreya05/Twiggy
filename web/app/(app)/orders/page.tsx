"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Page } from "@/components/layout/Page";
import { OrdersTable } from "@/components/orders/OrdersTable";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import type { OrderView } from "@/lib/api/types";
import { useGenie } from "@/lib/state/GenieProvider";

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; orders: OrderView[] };

export default function OrdersPage() {
  const { profile } = useGenie();
  const [load, setLoad] = useState<Load>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    getApi()
      .listOrders()
      .then((orders) => {
        if (!alive) return;
        const sorted = [...orders].sort(
          (a, b) => Date.parse(b.placed_at) - Date.parse(a.placed_at),
        );
        setLoad({ state: "ready", orders: sorted });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        if (err instanceof ApiError && err.kind === "unauthorized") return;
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
  }, []);

  return (
    <Page
      title="Your orders"
      back={{ href: "/", label: "Back to Genie" }}
    >
      <div>
        {load.state === "loading" && <Skeleton lines={6} />}
        {load.state === "error" && <Notice tone="error">{load.message}</Notice>}
        {load.state === "ready" && load.orders.length === 0 && (
          <p className="text-ink">
            You have not placed an order yet.{" "}
            <Link href="/" className="text-chili underline">
              Ask Genie for something to eat
            </Link>
            .
          </p>
        )}
        {load.state === "ready" && load.orders.length > 0 && (
          <OrdersTable orders={load.orders} personId={profile?.person_id} />
        )}
      </div>
    </Page>
  );
}
