"use client";

import { ChatColumn } from "@/components/chat/ChatColumn";
import { MobileSheet } from "@/components/rail/MobileSheet";
import { RightRail } from "@/components/rail/RightRail";
import { useGenie } from "@/lib/state/GenieProvider";
import { cartSummary } from "@/lib/profileSummary";

export default function GenieScreen() {
  const { cart, chat } = useGenie();
  return (
    <>
      <div className="grid h-full grid-cols-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[62fr_1px_38fr]">
        <section aria-label="Chat" className="min-h-0 pb-14 md:pb-0">
          <ChatColumn />
        </section>
        <div className="hidden bg-rule md:block" aria-hidden="true" />
        <aside aria-label="Your order" className="quiet-scroll hidden min-h-0 overflow-y-auto p-6 md:block">
          <RightRail />
        </aside>
      </div>
      <MobileSheet summary={cartSummary(cart.view)} canOrder={!!cart.view?.items.length} busy={chat.streaming}>
        <RightRail />
      </MobileSheet>
    </>
  );
}
