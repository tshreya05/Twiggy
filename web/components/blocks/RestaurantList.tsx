"use client";

import { DishRows } from "@/components/blocks/DishRows";
import { TextButton } from "@/components/ui/TextButton";
import { useGenie } from "@/lib/state/GenieProvider";
import { formatINR } from "@/lib/format";
import type { RestaurantSummary } from "@/lib/api/types";
import type { RestaurantEntry } from "@/lib/chat/group";

function RestaurantLine({ r }: { r: RestaurantSummary }) {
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
      </div>
      {r.description && <p className="mt-1 text-[13px]">{r.description}</p>}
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
            <RestaurantLine r={r} />
            {dishes && dishes.length > 0 && (
              <div
                className="mt-3 border-l-2 border-rule pl-4"
                aria-label={`${r.name} menu`}
              >
                <DishRows dishes={dishes} />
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
  name,
  dishes,
}: {
  name: string;
  dishes: Parameters<typeof DishRows>[0]["dishes"];
}) {
  return (
    <section aria-label={`${name} menu`}>
      <p className="mb-2 font-medium text-ink">{name}</p>
      <DishRows dishes={dishes} />
    </section>
  );
}
