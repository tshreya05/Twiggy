"use client";

import { useGenie } from "@/lib/state/GenieProvider";

export const SUGGESTIONS = [
  "Something spicy under ₹300, quick",
  "My usual from last week",
  "Dinner for two, no dairy",
  "Track my order",
] as const;

export function EmptyState() {
  const { profile, send } = useGenie();
  const name = profile?.name?.trim();
  return (
    <div className="pt-8 md:pt-16">
      <h1 className="font-display text-[32px] font-normal leading-tight text-ink">
        {name ? `Hello, ${name}.` : "Hello."} What are you craving?
      </h1>
      <ul className="mt-6 divide-y divide-rule border-y border-rule">
        {SUGGESTIONS.map((s) => (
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
    </div>
  );
}
