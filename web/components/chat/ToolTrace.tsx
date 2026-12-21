"use client";

import { useId, useState } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { traceSummary, type ToolStep } from "@/lib/chat/reducer";

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "";
  } catch {
    return String(value);
  }
}

function StatusIcon({ status }: { status: ToolStep["status"] }) {
  if (status === "running") {
    return (
      <span
        role="img"
        aria-label="Running"
        className="spin inline-block h-3 w-3 rounded-full border border-ink-3 border-t-transparent"
      />
    );
  }
  if (status === "ok") return <Icon icon={Check} size={14} aria-label="Done" aria-hidden={false} role="img" />;
  return <Icon icon={X} size={14} className="text-chili" aria-label="Failed" aria-hidden={false} role="img" />;
}

export function ToolTrace({ steps }: { steps: ToolStep[] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (steps.length === 0) return null;
  return (
    <div className="font-mono text-[12px] leading-5 text-ink-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-8 items-center gap-1 text-left text-ink-3 hover:text-ink"
      >
        <Icon
          icon={ChevronRight}
          size={14}
          className={`shrink-0 transition-transform duration-150 ease-out ${open ? "rotate-90" : ""}`}
        />
        <span>{traceSummary(steps)}</span>
      </button>
      {open && (
        <ol id={panelId} className="mt-1 space-y-2 border-l border-rule pl-3">
          {steps.map((s) => (
            <li key={s.call_id}>
              <div className="flex items-center gap-2">
                <StatusIcon status={s.status} />
                <span className="text-ink-3">{s.name}</span>
                {s.duration_ms !== undefined && <span className="ml-auto tabular">{s.duration_ms} ms</span>}
              </div>
              <pre className="mt-1 max-h-48 overflow-auto rounded-sm border border-rule bg-paper p-2 text-ink-3">
                {pretty({ args: s.args, ...(s.result !== undefined ? { result: s.result } : {}) })}
              </pre>
              {s.error && <p className="mt-1 text-chili">{s.error}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
