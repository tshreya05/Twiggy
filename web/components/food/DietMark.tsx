export function DietMark({ veg, className = "" }: { veg: boolean; className?: string }) {
  const color = veg ? "var(--veg)" : "var(--nonveg)";
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 12 12"
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      className={`inline-block shrink-0 ${className}`}
    >
      <rect x={0.75} y={0.75} width={10.5} height={10.5} rx={1} fill="none" stroke={color} strokeWidth={1.25} />
      {veg ? <circle cx={6} cy={6} r={2.6} fill={color} /> : <path d="M6 3 L9 8.75 H3 Z" fill={color} />}
    </svg>
  );
}
