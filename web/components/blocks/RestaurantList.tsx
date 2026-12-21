import { formatINR } from "@/lib/format";
import type { RestaurantSummary } from "@/lib/api/types";

export function RestaurantList({ restaurants }: { restaurants: RestaurantSummary[] }) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {restaurants.map((r) => (
        <li key={r.restaurant_id} className={`py-3 ${r.is_open ? "text-ink" : "text-ink-3"}`}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-medium">{r.name}</span>
            {!r.is_open && <span className="label">CLOSED</span>}
            <span className="text-[13px]">{r.cuisine}</span>
            <span className="text-[13px] tabular-nums">{r.rating.toFixed(1)}</span>
            <span className="text-[13px] tabular-nums">{r.eta_min} min</span>
            {r.cheapest_dish_inr !== null && (
              <span className="text-[13px] tabular-nums">from {formatINR(r.cheapest_dish_inr)}</span>
            )}
          </div>
          {r.description && <p className="mt-1 text-[13px]">{r.description}</p>}
        </li>
      ))}
    </ul>
  );
}
