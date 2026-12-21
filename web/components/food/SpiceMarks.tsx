import { spiceMarks } from "@/lib/format";

const CHILLI = "M10.5 2.2c-.2 1.1-.9 1.9-1.9 2.3C5.6 5.6 3.2 8.7 2 13.2c4.5-.9 7.7-3.6 8.9-6.3.5-1.1.5-2.6-.4-4.7z";

export function SpiceMarks({ level, className = "" }: { level: number; className?: string }) {
  const marks = spiceMarks(level);
  const filled = marks.filter(Boolean).length;
  return (
    <span
      role="img"
      aria-label={`Spice ${filled} of 5`}
      className={`inline-flex items-center gap-0.5 ${className}`}
    >
      {marks.map((on, i) => (
        <svg key={i} width={10} height={12} viewBox="0 0 14 14" aria-hidden="true">
          <path
            d={CHILLI}
            fill={on ? "var(--chili)" : "none"}
            stroke={on ? "var(--chili)" : "var(--rule)"}
            strokeWidth={1.25}
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}

