"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PreviewDetails } from "@/components/orders/PreviewDetails";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { PreviewOrder } from "@/lib/api/types";
import { checkoutProblem, isBlocked, sameCart } from "@/lib/checkout";
import { useGenie } from "@/lib/state/GenieProvider";
import { ReviewRequest } from "./ReviewRequest";

/**
 * Cart → "Review order" → preview → "Place order". `children` is the editable cart, hidden during the review.
 * It calls the server's preview and place directly, so it works without the chat model.
 */
export function Checkout({ children }: { children: ReactNode }) {
  const { cart, chat, previewOrder, placeOrder } = useGenie();
  const [preview, setPreview] = useState<PreviewOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Genie or another tab changed the cart: the preview no longer describes it, so go back to the cart.
  const review = preview && cart.view && sameCart(preview.cart, cart.view) ? preview : null;
  const reviewId = review?.confirmation_id;
  useEffect(() => {
    if (reviewId) heading.current?.focus();
  }, [reviewId]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError("protocol", MESSAGES.generic);
      const { message, startAgain } = checkoutProblem(e);
      setProblem(message);
      if (startAgain) setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  const start = () => void run(async () => setPreview(await previewOrder()));

  // "Place order" in the phone's cart bar comes straight here. A blocked cart stays on the cart, which says why.
  const requested = useContext(ReviewRequest);
  const handled = useRef(requested);
  useEffect(() => {
    if (requested === handled.current) return;
    handled.current = requested;
    if (cart.view && !isBlocked(cart.view)) start();
  });

  const notice = problem && <Notice tone="error">{problem}</Notice>;

  if (!review) {
    return (
      <>
        {children}
        {notice}
        <Button disabled={busy || chat.streaming || !cart.view || isBlocked(cart.view)} onClick={start} className="w-full">
          {busy ? "Checking…" : "Review order"}
        </Button>
      </>
    );
  }

  return (
    <section aria-label="Review your order" className="flex flex-col gap-3">
      <h3 ref={heading} tabIndex={-1} className="font-display text-[20px] leading-tight text-ink outline-none">
        Review your order
      </h3>
      <div>
        <PreviewDetails
          key={review.confirmation_id}
          preview={review}
          busy={busy || chat.streaming}
          onPlace={(confirmedTotal) =>
            void run(async () => {
              await placeOrder(review.confirmation_id, confirmedTotal);
              setPreview(null);
            })
          }
          onChange={() => setPreview(null)}
          changeLabel="Back to cart"
          expiredText="This preview expired."
          expiredAction={
            <Button disabled={busy || chat.streaming} onClick={start}>
              Review again
            </Button>
          }
        />
      </div>
      {notice}
    </section>
  );
}
