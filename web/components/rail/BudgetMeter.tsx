import { budgetMeter, type BudgetLevel } from "@/lib/budget";
import { formatINR } from "@/lib/format";

const FILL: Record<BudgetLevel, string> = {
  ok: "bg-ink",
  warn: "bg-saffron",
  over: "bg-chili",
};

/** Thin bar showing the cart total against the budget. Saffron is a fill only, never text. */
export function BudgetMeter({ total, budget }: { total: number; budget: number }) {
  const { fill, level } = budgetMeter(total, budget);
  const caption = `${formatINR(total)} of ${formatINR(budget)}`;
  return (
    <div>
      <div
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={total}
        aria-valuetext={caption}
        className="h-1 w-full overflow-hidden rounded-sm bg-rule"
      >
        <div
          data-level={level}
          className={`h-full transition-[width] duration-200 ease-out ${FILL[level]}`}
          style={{ width: `${fill * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-[12px] tabular-nums text-ink-2">{caption}</p>
    </div>
  );
}
