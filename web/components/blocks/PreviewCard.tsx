"use client";

import { PreviewDetails } from "@/components/orders/PreviewDetails";
import type { PreviewOrder } from "@/lib/api/types";
import { confirmMessage } from "@/lib/preview";
import { useGenie } from "@/lib/state/GenieProvider";

/** Genie's preview in the chat. Placing sends the user's "yes" as a message; Genie then places the order. */
export function PreviewCard({ preview }: { preview: PreviewOrder }) {
  const { send, focusComposer, chat } = useGenie();
  return (
    <section aria-label="Order preview" className="border-t border-dashed border-rule bg-paper py-3">
      <PreviewDetails
        preview={preview}
        busy={chat.streaming}
        onPlace={() => send(confirmMessage(preview))}
        onChange={focusComposer}
        changeLabel="Change something"
        expiredText="This preview expired. Ask Genie to refresh it."
      />
    </section>
  );
}
