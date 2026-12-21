"use client";

import { useEffect, useId, useState } from "react";
import { Price } from "@/components/food/Price";
import { Button } from "@/components/ui/Button";
import type { PreviewOrder } from "@/lib/api/types";
import { formatCountdown } from "@/lib/countdown";
import { formatINR } from "@/lib/format";
import { confirmMessage, previewState } from "@/lib/preview";
import { useGenie } from "@/lib/state/GenieProvider";

export function PreviewCard({ preview }: { preview: PreviewOrder }) {
  const { send, focusComposer, chat } = useGenie();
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
  const busy = chat.streaming;

  return (
    <section aria-label="Order preview" className="border-t border-dashed border-rule bg-paper py-3">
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
      <p className="mt-2 text-[13px] text-ink-2">
        {preview.delivery_address ?? "No delivery address"} · {preview.eta_min} min
      </p>
      {expired ? (
        <p className="mt-2 text-[13px] text-ink">This preview expired. Ask Genie to refresh it.</p>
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
              disabled={expired}
              onChange={(e) => setTicked(e.target.checked)}
            />
            <span>I confirm {total}</span>
          </label>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!canPlace || busy} onClick={() => send(confirmMessage(preview))}>
          Place order
        </Button>
        <Button variant="ghost" disabled={expired || busy} onClick={focusComposer}>
          Change something
        </Button>
      </div>
    </section>
  );
}
