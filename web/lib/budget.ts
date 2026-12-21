export type BudgetLevel = "ok" | "warn" | "over";

export function budgetMeter(total: number, budget: number): { ratio: number; fill: number; level: BudgetLevel } {
  const t = Number.isFinite(total) ? total : 0;
  if (!Number.isFinite(budget) || budget <= 0) {
    return t > 0 ? { ratio: 1, fill: 1, level: "over" } : { ratio: 0, fill: 0, level: "ok" };
  }
  const ratio = t / budget;
  const fill = Math.max(0, Math.min(1, ratio));
  const level: BudgetLevel = ratio > 1 ? "over" : ratio > 0.85 ? "warn" : "ok";
  return { ratio, fill, level };
}
