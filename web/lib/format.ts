const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0, minimumFractionDigits: 0 });

/** "₹" followed by a whole number with Indian digit grouping, e.g. ₹2,240. */
export function formatINR(n: number): string {
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  // Avoid "-0" rendering.
  return "\u20B9" + inr.format(rounded === 0 ? 0 : rounded);
}

/** Five booleans; the first clamp(level, 0, 5) are true. */
export function spiceMarks(level: number): boolean[] {
  const n = Number.isFinite(level) ? Math.min(5, Math.max(0, Math.round(level))) : 0;
  return Array.from({ length: 5 }, (_, i) => i < n);
}
