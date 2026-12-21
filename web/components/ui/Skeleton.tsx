export interface SkeletonProps {
  lines?: number;
  className?: string;
}

/** Loading placeholder made of plain lines in --paper-2. No spinner, no shimmer. */
export function Skeleton({ lines = 3, className = "" }: SkeletonProps) {
  return (
    <div className={`flex flex-col gap-3 ${className}`} role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="h-3 rounded-sm bg-paper-2"
          style={{ width: i === lines - 1 && lines > 1 ? "60%" : "100%" }}
        />
      ))}
    </div>
  );
}
