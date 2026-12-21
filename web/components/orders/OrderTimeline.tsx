import type { OrderView } from "@/lib/api/types";
import { timelineSteps, type StepState } from "@/lib/timeline";

export interface OrderTimelineProps {
  order: OrderView;
  orientation?: "vertical" | "horizontal";
  className?: string;
}

/** HH:mm in the viewer's local time, or null when the timestamp is missing or invalid. */
export function formatTime(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const dotClass: Record<StepState, string> = {
  done: "bg-ink",
  current: "pulse bg-ink",
  future: "border border-ink-3 bg-transparent",
  cancelled: "bg-chili",
};
const textClass: Record<StepState, string> = {
  done: "text-ink",
  current: "text-ink font-medium",
  future: "text-ink-3",
  cancelled: "text-chili",
};
const stateText: Record<StepState, string> = {
  done: "done",
  current: "current",
  future: "upcoming",
  cancelled: "cancelled",
};

/** Order progress as an ordered list. Done steps are ink, the current step pulses, future steps are --ink-3. */
export function OrderTimeline({ order, orientation = "vertical", className = "" }: OrderTimelineProps) {
  const steps = timelineSteps(order);
  const horizontal = orientation === "horizontal";
  return (
    <ol
      aria-label="Order progress"
      className={`${horizontal ? "flex items-start gap-2" : "flex flex-col"} ${className}`}
    >
      {steps.map((s, i) => {
        const time = formatTime(s.at);
        const last = i === steps.length - 1;
        return (
          <li
            key={s.key}
            aria-current={s.state === "current" ? "step" : undefined}
            className={horizontal ? "flex min-w-0 flex-1 flex-col gap-1" : "flex gap-3"}
          >
            {horizontal ? (
              <div className="flex items-center" aria-hidden="true">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass[s.state]}`} />
                {!last && <span className="ml-1 h-px flex-1 bg-rule" />}
              </div>
            ) : (
              <div className="flex flex-col items-center" aria-hidden="true">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotClass[s.state]}`} />
                {!last && <span className="my-1 w-px flex-1 bg-rule" />}
              </div>
            )}
            <div className={`${horizontal ? "" : "pb-4"} text-[13px] leading-snug ${textClass[s.state]}`}>
              <span className="block">
                {s.label}
                <span className="sr-only">, {stateText[s.state]}</span>
              </span>
              {time && <span className="block tabular-nums text-[12px]">{time}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
