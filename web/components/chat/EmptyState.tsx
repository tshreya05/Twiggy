"use client";

import Link from "next/link";
import { suggestions } from "@/lib/suggestions";
import { useGenie } from "@/lib/state/GenieProvider";

// Used while the list is still hidden, so the page built in advance and the browser agree.
const NOON = new Date(0);

export function EmptyState() {
  const { profile, send, hasOrdered, latestOrderId } = useGenie();
  const name = profile?.name?.trim();
  return (
    <div className="pt-8 md:pt-16">
      <h1 className="font-display text-[32px] font-normal leading-tight text-ink">
        {profile?.ordering_for
          ? `Ordering for ${profile.ordering_for}. What would they like?`
          : `${name ? `Hello, ${name}.` : "Hello."} What are you craving?`}
      </h1>
      {/* Hidden, but holding its space, until we know whether there are past orders: no text swaps under the cursor. */}
      <ul className={`mt-6 divide-y divide-rule border-y border-rule ${hasOrdered === null ? "invisible" : ""}`}>
        {suggestions(hasOrdered === true, latestOrderId !== null, hasOrdered === null ? NOON : new Date()).map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => send(s)}
              className="min-h-11 w-full py-2 text-left font-display text-[18px] text-ink hover:text-chili"
            >
              {s}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[14px] text-ink-2">
        Prefer to look around?{" "}
        <Link href="/browse" className="underline hover:text-ink">
          Browse restaurants
        </Link>
      </p>
    </div>
  );
}
