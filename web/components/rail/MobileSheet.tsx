"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ReviewRequest } from "./ReviewRequest";
import { ChevronUp } from "lucide-react";

export interface MobileSheetProps {
  summary: string;
  /** There is something in the cart, so the bar offers "Place order". */
  canOrder?: boolean;
  /** Genie is replying: ordering waits. */
  busy?: boolean;
  children?: ReactNode;
}

/**
 * Bottom sheet below md: a 56px bar that expands to 80vh. Its "Place order" opens the order summary; the order is placed
 * only by the button there.
 */
export function MobileSheet({ summary, canOrder = false, busy = false, children }: MobileSheetProps) {
  const [open, setOpen] = useState(false);
  const [reviews, setReviews] = useState(0);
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
      style={{ height: open ? "80vh" : 56 }}
    >
      <div className="flex h-14 shrink-0 items-center gap-3 px-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="flex h-full min-w-0 flex-1 items-center justify-between gap-3 text-left text-[14px] text-ink"
        >
          <span className="truncate tabular-nums">{summary}</span>
          {open ? <span className="text-chili">Close</span> : !canOrder && <Icon icon={ChevronUp} size={18} />}
        </button>
        {canOrder && !open && (
          <Button
            disabled={busy}
            onClick={() => {
              setOpen(true);
              setReviews((n) => n + 1);
            }}
            className="shrink-0"
          >
            Place order
          </Button>
        )}
      </div>
      <div id={panelId} hidden={!open} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <ReviewRequest.Provider value={reviews}>{children}</ReviewRequest.Provider>
      </div>
    </section>
  );
}
