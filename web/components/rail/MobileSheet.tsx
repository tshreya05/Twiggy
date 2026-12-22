"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { ChevronUp } from "lucide-react";

export interface MobileSheetProps {
  summary: string;
  children?: ReactNode;
}

/** Bottom sheet below md: a 48px summary bar that expands to 80vh. */
export function MobileSheet({ summary, children }: MobileSheetProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  // "/#cart" is the Browse page's "View cart" link.
  useEffect(() => {
    if (window.location.hash === "#cart") setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section
      aria-label="Cart"
      className="fixed inset-x-0 bottom-0 z-20 flex flex-col border-t border-rule bg-paper md:hidden"
      style={{ height: open ? "80vh" : 48 }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-12 shrink-0 items-center justify-between px-4 text-[14px] text-ink"
      >
        <span className="tabular-nums">{summary}</span>
        <Icon icon={ChevronUp} size={18} className={open ? "rotate-180" : ""} />
      </button>
      <div id={panelId} hidden={!open} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {children}
      </div>
    </section>
  );
}
