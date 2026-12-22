"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { BrowseRestaurant } from "@/components/browse/BrowseRestaurant";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextButton } from "@/components/ui/TextButton";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { RestaurantSummary } from "@/lib/api/types";
import { CUISINES, QUICK, browseFilters } from "@/lib/browse";
import { cartSummary } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";

const TYPING_MS = 300;

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick(): void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-9 rounded-sm border px-3 text-[13px] ${
        on ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink"
      }`}
    >
      {label}
    </button>
  );
}

/** Search, filter and order without the chat model. Same rules as Genie: unsafe dishes never appear. */
export function Browse() {
  const { cart } = useGenie();
  const searchId = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [quick, setQuick] = useState<string[]>([]);
  const [found, setFound] = useState<{ key: string; restaurants: RestaurantSummary[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(text), TYPING_MS);
    return () => clearTimeout(t);
  }, [text]);

  const filters = useMemo(() => browseFilters(query, cuisine, quick), [query, cuisine, quick]);
  const key = JSON.stringify(filters);

  useEffect(() => {
    let live = true; // an answer to an older search must not replace a newer one
    getApi()
      .searchRestaurants(filters)
      .then((res) => {
        if (!live) return;
        setFound({ key: JSON.stringify(filters), restaurants: res.restaurants });
        setError(null);
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof ApiError ? err.message : MESSAGES.generic);
      });
    return () => {
      live = false;
    };
  }, [filters]);

  const filtered = key !== "{}";
  const inCart = (cart.view?.items.length ?? 0) > 0;

  function clear() {
    setText("");
    setQuery("");
    setCuisine(null);
    setQuick([]);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div>
          <label htmlFor={searchId} className="label mb-2 block">
            Search
          </label>
          <input
            id={searchId}
            type="search"
            value={text}
            maxLength={100}
            autoComplete="off"
            placeholder="A dish, restaurant or cuisine"
            onChange={(e) => setText(e.target.value)}
            className="h-11 w-full rounded-sm border border-rule bg-paper px-3 text-[15px] text-ink placeholder:text-ink-3"
          />
        </div>
        <div role="group" aria-label="Cuisine" className="flex flex-wrap gap-2">
          {CUISINES.map((c) => (
            <Chip key={c} label={c} on={cuisine === c} onClick={() => setCuisine(cuisine === c ? null : c)} />
          ))}
        </div>
        <div role="group" aria-label="Filters" className="flex flex-wrap gap-2">
          {QUICK.map(({ label }) => (
            <Chip
              key={label}
              label={label}
              on={quick.includes(label)}
              onClick={() => setQuick((q) => (q.includes(label) ? q.filter((x) => x !== label) : [...q, label]))}
            />
          ))}
        </div>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {!found && !error && <Skeleton lines={6} />}
      {found && (
        <div>
          <p role="status" className="mb-2 flex min-h-10 items-center gap-2 text-[13px] text-ink-2">
            {found.restaurants.length === 0
              ? "Nothing matches that and fits your diet and allergies."
              : `${found.restaurants.length} ${found.restaurants.length === 1 ? "restaurant" : "restaurants"}`}
            {filtered && (
              <TextButton onClick={clear} className="text-[13px]">
                Clear filters
              </TextButton>
            )}
          </p>
          {found.restaurants.length > 0 && (
            <ul className="divide-y divide-rule border-y border-rule">
              {found.restaurants.map((r) => (
                <BrowseRestaurant key={`${r.restaurant_id}|${found.key}`} restaurant={r} filters={JSON.parse(found.key)} />
              ))}
            </ul>
          )}
        </div>
      )}

      {inCart && (
        <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-md border border-ink bg-paper py-2 pl-4 pr-2">
          <span className="text-[14px] tabular-nums text-ink">{cartSummary(cart.view)}</span>
          <Link
            href="/#cart"
            className="inline-flex min-h-10 items-center rounded-sm bg-chili px-4 text-[15px] font-medium text-paper hover:bg-ink"
          >
            View cart
          </Link>
        </div>
      )}
    </div>
  );
}
