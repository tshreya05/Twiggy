"use client";

import { useId, useState } from "react";
import { DishCards } from "@/components/blocks/DishCards";
import { RestaurantLine } from "@/components/blocks/RestaurantList";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextButton } from "@/components/ui/TextButton";
import { getApi } from "@/lib/api";
import type { BrowseFilters, MenuResult } from "@/lib/api/client";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { RestaurantSummary } from "@/lib/api/types";
import { menuFilters } from "@/lib/browse";

/** One restaurant; its menu loads the first time it is opened. */
export function BrowseRestaurant({ restaurant: r, filters }: { restaurant: RestaurantSummary; filters: BrowseFilters }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<MenuResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setOpen(!open);
    if (open || menu) return;
    setError(null);
    try {
      setMenu(await getApi().getMenu(r.restaurant_id, menuFilters(filters, r)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : MESSAGES.generic);
    }
  }

  const count = `${r.matching_dish_count} ${r.matching_dish_count === 1 ? "dish" : "dishes"}`;
  return (
    <li className={`py-3 ${r.is_open ? "text-ink" : "text-ink-3"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-2">
          <RestaurantLine r={r} describe={false} />
        </div>
        {r.is_open && (
          <TextButton
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`${open ? "Hide" : "Show"} the ${r.name} menu, ${count}`}
            onClick={() => void toggle()}
            className="shrink-0"
          >
            {open ? "Hide" : count}
          </TextButton>
        )}
      </div>
      <div id={panelId} hidden={!open} className="mt-3 min-w-0">
        {error && <Notice tone="error">{error}</Notice>}
        {!menu && !error && <Skeleton lines={4} />}
        {menu && <DishCards dishes={menu.dishes} label={`${r.name} menu`} />}
        {menu && menu.hidden_unsafe_count > 0 && (
          <p className="mt-2 text-[13px] text-ink-2">
            {menu.hidden_unsafe_count} more {menu.hidden_unsafe_count === 1 ? "is" : "are"} hidden because of your diet or
            allergies.
          </p>
        )}
      </div>
    </li>
  );
}
