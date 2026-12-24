"use client";

import { type ReactNode, useId, useState } from "react";
import { DishCards } from "@/components/blocks/DishCards";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextButton } from "@/components/ui/TextButton";
import { getApi } from "@/lib/api";
import type { BrowseFilters } from "@/lib/api/client";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { MenuDish } from "@/lib/api/types";
import { menuOrder } from "@/lib/browse";

/**
 * A restaurant's whole menu, every dish in the dataset, behind a button beside `children`. Dishes the user can't have are
 * shown with the reason and can't be added. Loads the first time it is opened.
 */
export function FullMenu({
  restaurant,
  filters = {},
  children,
}: {
  restaurant: { restaurant_id: string; name: string; cuisine?: string; is_open?: boolean };
  /** What was searched for: those dishes come first. */
  filters?: BrowseFilters;
  children: ReactNode;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [dishes, setDishes] = useState<MenuDish[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const takesOrders = restaurant.is_open !== false;

  async function toggle() {
    setOpen(!open);
    if (open || dishes) return;
    setError(null);
    try {
      setDishes(menuOrder((await getApi().getMenu(restaurant.restaurant_id)).dishes, filters, restaurant));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : MESSAGES.generic);
    }
  }

  const fit = dishes?.filter((d) => d.safe_for_user).length ?? 0;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-2">{children}</div>
        <TextButton
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? "Hide" : "Show"} the full ${restaurant.name} menu`}
          onClick={() => void toggle()}
          className="shrink-0"
        >
          {open ? "Hide menu" : "Full menu"}
        </TextButton>
      </div>
      <div id={panelId} hidden={!open} className="mt-3 min-w-0">
        {error && <Notice tone="error">{error}</Notice>}
        {!dishes && !error && <Skeleton lines={4} />}
        {dishes && (
          <>
            <p className="mb-3 text-[13px] text-ink-2">
              {dishes.length} dishes
              {fit < dishes.length && `, ${fit} of them fit your diet and allergies`}.
              {!takesOrders && " This restaurant is closed, so nothing can be ordered."}
            </p>
            <DishCards dishes={dishes} label={`Full ${restaurant.name} menu`} grid orderable={takesOrders} />
          </>
        )}
      </div>
    </>
  );
}
