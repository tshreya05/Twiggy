import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { InlineOrder } from "@/components/blocks/InlineOrder";
import { PreviewCard } from "@/components/blocks/PreviewCard";
import { RestaurantList, RestaurantMenu } from "@/components/blocks/RestaurantList";
import { Markdown } from "@/components/chat/Markdown";
import { ToolTrace } from "@/components/chat/ToolTrace";
import { type Block, groupParts, replyFirst } from "@/lib/chat/group";
import type { Message } from "@/lib/chat/reducer";
import { type WaitStage, useWaitStage } from "@/lib/useWaitStage";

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
      return <RestaurantMenu id={part.restaurant_id} name={part.restaurant_name} dishes={part.dishes} />;
    case "preview":
      return <PreviewCard preview={part.preview} />;
    case "order":
      return <InlineOrder orderId={part.order_id} />;
    default:
      return null;
  }
}

/** What to say while there are no new words yet, so a slow reply never looks frozen. */
function Waiting({ stage, hasFood }: { stage: WaitStage; hasFood: boolean }) {
  if (stage === "normal") return <p className="text-ink-2">{hasFood ? "Genie is writing a reply…" : "Genie is thinking…"}</p>;
  if (stage === "slow") return <p className="text-ink-2">Still working on it. This one is taking a little longer…</p>;
  return (
    <p className="text-ink-2">
      Still working, but this is much slower than usual. You can keep waiting, stop and ask again, or{" "}
      <Link href="/browse" className="underline hover:text-ink">
        browse restaurants
      </Link>
      .
    </p>
  );
}

/** `action` sits beside the name, e.g. the Listen button on the latest reply. */
export function GenieTurn({ message, action }: { message: GenieMessage; action?: ReactNode }) {
  const streaming = message.status === "streaming";
  const blocks = replyFirst(groupParts(message.parts));
  const hasText = blocks[0]?.kind === "text";
  // Before the first words, count from the start of the turn; after that, from the last sign of progress.
  const stage = useWaitStage(streaming, hasText ? message : message.id);
  return (
    <div className="rise" aria-live={streaming ? "polite" : undefined} aria-busy={streaming}>
      <div className="flex min-h-8 items-center gap-3">
        <span className="label">GENIE</span>
        {action}
      </div>
      <div className="mt-1 space-y-3 text-ink">
        <ToolTrace steps={message.steps} />
        {/* The food arrives a few seconds before the words: this holds the reply's place above it. */}
        {streaming && !hasText && <Waiting stage={stage} hasFood={blocks.length > 0} />}
        {blocks.map((part, i) => (
          <Fragment key={i}>
            <PartView part={part} />
            {i === 0 && streaming && hasText && stage !== "normal" && <Waiting stage={stage} hasFood />}
          </Fragment>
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
