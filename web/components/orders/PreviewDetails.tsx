"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Price } from "@/components/food/Price";
import { Button } from "@/components/ui/Button";
import type { PreviewOrder } from "@/lib/api/types";
import { formatCountdown } from "@/lib/countdown";
import { formatINR } from "@/lib/format";
import { previewState } from "@/lib/preview";

export interface PreviewDetailsProps {
  preview: PreviewOrder;
  busy: boolean;
  /** `confirmedTotal` is set only when the user ticked the amount. */
  onPlace(confirmedTotal: number | null): void;
  onChange(): void;
  changeLabel: string;
  expiredText: string;
  /** Replaces the two buttons once the preview has expired. */
  expiredAction?: ReactNode;
}

/** What will be ordered, for how much and to where. Used by Genie's preview card and the cart's checkout. */
export function PreviewDetails({
  preview, busy, onPlace, onChange, changeLabel, expiredText, expiredAction,
}: PreviewDetailsProps) {
  const [now, setNow] = useState(() => Date.now());
  const [ticked, setTicked] = useState(false);
  const checkId = useId();

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { expired, canPlace } = previewState(preview, now, ticked);
  const msLeft = Date.parse(preview.expires_at) - now;
  const total = formatINR(preview.total_inr);

  return (
    <>
      {preview.cart.restaurant_name && <p className="font-medium">{preview.cart.restaurant_name}</p>}
      <ul className="mt-2 space-y-1">
        {preview.cart.items.map((line) => (
          <li key={line.dish_id} className="flex justify-between gap-3">
            <span>
              {line.quantity} × {line.name}
            </span>
            <Price value={line.line_total_inr} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-baseline justify-between border-t border-rule pt-2">
        <span className="label">TOTAL</span>
        <span className="font-display text-[22px] tabular-nums">{total}</span>
      </div>
      <p className="mt-1 text-[13px] text-ink">Pay in cash on delivery</p>
      <p className="mt-2 text-[13px] text-ink-2">
        {preview.ordering_for && <strong className="font-medium text-ink">For {preview.ordering_for} · </strong>}
        {preview.delivery_address ?? (
          <>
            No delivery address.{" "}
            <Link href="/profile" className="underline hover:text-ink">
              Add one
            </Link>
          </>
        )}{" "}
        · {preview.eta_min} min
      </p>
      {expired ? (
        <p className="mt-2 text-[13px] text-ink">{expiredText}</p>
      ) : (
        <p className="mt-2 text-[13px] text-ink-2 tabular-nums">Confirmation expires in {formatCountdown(msLeft)}</p>
      )}
      {preview.requires_extra_confirmation && (
        <div className="mt-3 border-l-[3px] border-saffron bg-saffron-tint px-3 py-2 text-ink">
          <p>This order is {total}. Please confirm the amount.</p>
          <label htmlFor={checkId} className="mt-2 flex items-center gap-2">
            <input
              id={checkId}
              type="checkbox"
              checked={ticked}
              disabled={expired || busy}
              onChange={(e) => setTicked(e.target.checked)}
            />
            <span>I confirm {total}</span>
          </label>
        </div>
      )}
      {expired && expiredAction ? (
        <div className="mt-3">{expiredAction}</div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!canPlace || busy} onClick={() => onPlace(ticked ? preview.total_inr : null)}>
            Place order
          </Button>
          <Button variant="ghost" disabled={expired || busy} onClick={onChange}>
            {changeLabel}
          </Button>
        </div>
      )}
    </>
  );
}
