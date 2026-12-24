"use client";

import { DishCards } from "@/components/blocks/DishCards";
import { FullMenu } from "@/components/blocks/FullMenu";
import { TextButton } from "@/components/ui/TextButton";
import { useGenie } from "@/lib/state/GenieProvider";
import { formatINR } from "@/lib/format";
import { usualHours } from "@/lib/hours";
import type { MenuDish, RestaurantSummary } from "@/lib/api/types";
import type { RestaurantEntry } from "@/lib/chat/group";

export function RestaurantLine({ r, describe = true }: { r: RestaurantSummary; describe?: boolean }) {
  const usual = usualHours(r.open_hours, new Date());
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium">{r.name}</span>
        {!r.is_open && <span className="label">CLOSED</span>}
        <span className="text-[13px]">{r.cuisine}</span>
        <span className="text-[13px] tabular-nums">{r.rating.toFixed(1)}</span>
        <span className="text-[13px] tabular-nums">{r.eta_min} min</span>
        {r.cheapest_dish_inr !== null && (
          <span className="text-[13px] tabular-nums">
            from {formatINR(r.cheapest_dish_inr)}
          </span>
        )}
        {usual && <span className="text-[13px] tabular-nums">{usual.hours}</span>}
        {usual?.opens && r.is_open && (
          <span className="rounded-sm bg-saffron-tint px-1.5 text-[13px] text-ink">Usually opens at {usual.opens}</span>
        )}
      </div>
      {describe && r.description && <p className="mt-1 text-[13px]">{r.description}</p>}
    </>
  );
}

/** Restaurants Genie found; a restaurant whose menu Genie opened shows its dishes right under it. */
export function RestaurantList({
  entries,
  total,
  shown,
}: {
  entries: RestaurantEntry[];
  total: number;
  shown: number;
}) {
  const { send } = useGenie();
  return (
    <div>
      <ul className="divide-y divide-rule border-y border-rule">
        {entries.map(({ restaurant: r, dishes }) => (
          <li
            key={r.restaurant_id}
            className={`py-3 ${r.is_open ? "text-ink" : "text-ink-3"}`}
          >
            <FullMenu restaurant={r}>
              <RestaurantLine r={r} />
            </FullMenu>
            {dishes && dishes.length > 0 && (
              <div className="mt-3 min-w-0 border-l-2 border-rule pl-4">
                <DishCards dishes={dishes} label={`${r.name} menu`} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {total > shown && (
        <p className="mt-2 text-[13px] text-ink-2">
          Showing {shown} of {total}.{" "}
          <TextButton
            className="min-h-0 px-0 text-[13px]"
            onClick={() => send(`Show me all ${total} restaurants`)}
          >
            Show all {total}
          </TextButton>
        </p>
      )}
    </div>
  );
}

/** A menu Genie opened without listing the restaurant first: headed by the restaurant's name. */
export function RestaurantMenu({
  id,
  name,
  dishes,
}: {
  id: string;
  name: string;
  dishes: MenuDish[];
}) {
  return (
    <div className="min-w-0">
      <FullMenu restaurant={{ restaurant_id: id, name }}>
        <p className="font-medium text-ink">{name}</p>
      </FullMenu>
      <div className="mt-2">
        <DishCards dishes={dishes} label={`${name} menu`} />
      </div>
    </div>
  );
}
