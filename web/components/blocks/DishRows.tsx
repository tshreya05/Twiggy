"use client";

import { useEffect, useRef, useState } from "react";
import { DietMark } from "@/components/food/DietMark";
import { Price } from "@/components/food/Price";
import { SpiceMarks } from "@/components/food/SpiceMarks";
import { TextButton } from "@/components/ui/TextButton";
import type { MenuDish } from "@/lib/api/types";
import { useGenie } from "@/lib/state/GenieProvider";

const MESSAGE_MS = 4000;

export function DishRows({ dishes }: { dishes: MenuDish[] }) {
  const { editCart, cart } = useGenie();
  const [shownId, setShownId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function add(id: string) {
    await editCart(id, 1, "increment");
    setShownId(id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShownId(null), MESSAGE_MS);
  }

  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {dishes.map((d) => (
        <li key={d.dish_id} className="py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <DietMark veg={d.veg} />
            <span className="font-medium">{d.name}</span>
            <SpiceMarks level={d.spice_level} />
            {d.allergens.length > 0 && <span className="text-[13px] text-ink-2">{d.allergens.join(", ")}</span>}
            <span className="ml-auto flex items-center gap-2">
              <Price value={d.price_inr} />
              <TextButton
                disabled={!d.safe_for_user}
                aria-label={`Add ${d.name}`}
                onClick={() => void add(d.dish_id)}
              >
                Add
              </TextButton>
            </span>
          </div>
          {!d.safe_for_user && d.blocked_reasons.length > 0 && (
            <p className="mt-1 text-[13px] text-chili">{d.blocked_reasons.join(" ")}</p>
          )}
          <p aria-live="polite" className="text-[13px] text-ink-2">
            {shownId === d.dish_id ? cart.notice : null}
          </p>
        </li>
      ))}
    </ul>
  );
}
