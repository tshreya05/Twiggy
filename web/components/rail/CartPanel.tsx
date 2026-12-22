"use client";

import { useMemo } from "react";
import { Price } from "@/components/food/Price";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { useGenie } from "@/lib/state/GenieProvider";
import { BudgetMeter } from "./BudgetMeter";
import { CartLineRow } from "./CartLineRow";
import { Checkout } from "./Checkout";
import { Violations } from "./Violations";

export function CartPanel() {
  const { cart, chat, editCart } = useGenie();
  const { view, loading, notice, changed } = cart;

  // Diet marks come from dishes Genie has already shown in this conversation.
  const vegById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const m of chat.messages) {
      if (m.role !== "genie") continue;
      for (const p of m.parts) {
        if (p.kind === "dishes") for (const d of p.dishes) map.set(d.dish_id, d.veg);
      }
    }
    return map;
  }, [chat.messages]);

  const empty = !view || view.items.length === 0;

  return (
    <section aria-label="Your order" className="flex flex-col gap-4">
      <Label as="h2">Your order</Label>

      {loading && !view ? (
        <Skeleton lines={4} />
      ) : empty ? (
        <p className="text-[14px] text-ink-2">Your cart is empty. Ask Genie for something to eat.</p>
      ) : (
        <Checkout>
          <div>
            <p className="font-display text-[20px] leading-tight text-ink">{view.restaurant_name}</p>
            {view.eta_min !== null && (
              <p className="mt-0.5 text-[13px] tabular-nums text-ink-2">Arrives in about {view.eta_min} min</p>
            )}
          </div>
          <ul className="-mx-2 flex flex-col">
            {view.items.map((line) => (
              <CartLineRow
                key={line.dish_id}
                line={line}
                veg={vegById.get(line.dish_id)}
                changed={changed.includes(line.dish_id)}
                onSet={(id, qty) => void editCart(id, qty, "set")}
              />
            ))}
          </ul>
          <div className="flex items-baseline justify-between border-t border-rule pt-3 text-[14px] text-ink">
            <span>Subtotal</span>
            <Price value={view.total_inr} />
          </div>
          <BudgetMeter total={view.total_inr} budget={view.budget_inr} />
          <Violations violations={view.violations} />
        </Checkout>
      )}

      {notice && <Notice>{notice}</Notice>}
    </section>
  );
}
