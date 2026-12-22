import type { ReactNode } from "react";
import Link from "next/link";
import { InlineOrder } from "@/components/blocks/InlineOrder";
import { PreviewCard } from "@/components/blocks/PreviewCard";
import { RestaurantList, RestaurantMenu } from "@/components/blocks/RestaurantList";
import { Markdown } from "@/components/chat/Markdown";
import { ToolTrace } from "@/components/chat/ToolTrace";
import { type Block, groupParts, replyFirst } from "@/lib/chat/group";
import type { Message } from "@/lib/chat/reducer";

type GenieMessage = Extract<Message, { role: "genie" }>;

/** One block of a reply: text, restaurants (with any menus Genie opened), a menu, a preview or an order. */
function PartView({ part }: { part: Block }) {
  switch (part.kind) {
    case "text":
      return (
        <div className="space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown text={part.text} />
        </div>
      );
    case "restaurants":
      return <RestaurantList entries={part.entries} total={part.total} shown={part.shown} />;
    case "menu":
      return <RestaurantMenu name={part.restaurant_name} dishes={part.dishes} />;
    case "preview":
      return <PreviewCard preview={part.preview} />;
    case "order":
      return <InlineOrder orderId={part.order_id} />;
    default:
      return null;
  }
}

/** `action` sits beside the name, e.g. the Listen button on the latest reply. */
export function GenieTurn({ message, action }: { message: GenieMessage; action?: ReactNode }) {
  const streaming = message.status === "streaming";
  const blocks = replyFirst(groupParts(message.parts));
  // The food arrives a few seconds before the words: hold the reply's place above it.
  const awaitingReply = streaming && blocks.length > 0 && blocks[0]?.kind !== "text";
  return (
    <div className="rise" aria-live={streaming ? "polite" : undefined} aria-busy={streaming}>
      <div className="flex min-h-8 items-center gap-3">
        <span className="label">GENIE</span>
        {action}
      </div>
      <div className="mt-1 space-y-3 text-ink">
        <ToolTrace steps={message.steps} />
        {awaitingReply && <p className="text-ink-2">Genie is writing a reply…</p>}
        {blocks.map((part, i) => (
          <PartView key={i} part={part} />
        ))}
        {message.status === "error" && message.error && (
          <div>
            <p className="text-chili">{message.error}</p>
            <p className="mt-1 text-[13px] text-ink-2">
              You can still{" "}
              <Link href="/browse" className="underline hover:text-ink">
                browse restaurants
              </Link>{" "}
              and order from your cart.
            </p>
          </div>
        )}
        {message.status === "stopped" && <p className="text-[13px] text-ink-2">Stopped.</p>}
      </div>
    </div>
  );
}
