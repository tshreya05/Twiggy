import { FullMenu } from "@/components/blocks/FullMenu";
import { RestaurantLine } from "@/components/blocks/RestaurantList";
import type { BrowseFilters } from "@/lib/api/client";
import type { RestaurantSummary } from "@/lib/api/types";

/** One restaurant with its full menu, the dishes that were searched for first. */
export function BrowseRestaurant({ restaurant: r, filters }: { restaurant: RestaurantSummary; filters: BrowseFilters }) {
  const n = r.matching_dish_count;
  const searched = Object.keys(filters).length > 0;
  return (
    <li className={`py-3 ${r.is_open ? "text-ink" : "text-ink-3"}`}>
      <FullMenu restaurant={r} filters={filters}>
        <RestaurantLine r={r} describe={false} />
        <p className="mt-1 text-[13px] text-ink-2">
          {n === 0
            ? `No ${searched ? "matching " : ""}dishes fit your diet and allergies`
            : `${n} ${searched ? "matching " : ""}${n === 1 ? "dish" : "dishes"} for you`}
        </p>
      </FullMenu>
    </li>
  );
}
