"use client";

import { Minus, Plus } from "lucide-react";
import { DietMark } from "@/components/food/DietMark";
import { Price } from "@/components/food/Price";
import { Icon } from "@/components/ui/Icon";
import type { CartLine } from "@/lib/api/types";

export interface CartLineRowProps {
  line: CartLine;
  /** Undefined when the dish's diet is not known on the client; the mark is then left out. */
  veg?: boolean;
  changed: boolean;
  onSet(dish_id: string, quantity: number): void;
}

const STEP_BTN =
  "flex h-10 w-10 items-center justify-center rounded text-ink hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-chili";

export function CartLineRow({ line, veg, changed, onSet }: CartLineRowProps) {
  return (
    <li
      data-changed={changed ? "true" : "false"}
      className={`flex items-center gap-3 rounded px-2 py-2 transition-colors duration-200 ease-out ${
        changed ? "bg-paper-2" : "bg-transparent"
      }`}
    >
      {veg !== undefined && <DietMark veg={veg} />}
      <span className="min-w-0 flex-1 text-[14px] text-ink">{line.name}</span>
      <div className="flex items-center">
        <button
          type="button"
          aria-label={`Decrease quantity of ${line.name}`}
          className={STEP_BTN}
          onClick={() => onSet(line.dish_id, line.quantity - 1)}
        >
          <Icon icon={Minus} size={16} />
        </button>
        <span aria-label={`Quantity ${line.quantity}`} className="w-6 text-center text-[14px] tabular-nums text-ink">
          {line.quantity}
        </span>
        <button
          type="button"
          aria-label={`Increase quantity of ${line.name}`}
          className={STEP_BTN}
          onClick={() => onSet(line.dish_id, line.quantity + 1)}
        >
          <Icon icon={Plus} size={16} />
        </button>
      </div>
      <Price value={line.line_total_inr} className="w-16 text-right text-[14px] text-ink" />
    </li>
  );
}
