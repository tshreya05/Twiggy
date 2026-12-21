import { DishRows } from "@/components/blocks/DishRows";
import { InlineOrder } from "@/components/blocks/InlineOrder";
import { PreviewCard } from "@/components/blocks/PreviewCard";
import { RestaurantList } from "@/components/blocks/RestaurantList";
import { Markdown } from "@/components/chat/Markdown";
import { ToolTrace } from "@/components/chat/ToolTrace";
import type { Message, Part } from "@/lib/chat/reducer";

type GenieMessage = Extract<Message, { role: "genie" }>;

/**
 * Inline result blocks (restaurants, dishes, preview, order) are rendered by
 * later tasks. Until then they render nothing.
 */
function PartView({ part }: { part: Part }) {
  switch (part.kind) {
    case "text":
      return (
        <div className="space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown text={part.text} />
        </div>
      );
    case "restaurants":
      return <RestaurantList restaurants={part.restaurants} />;
    case "dishes":
      return <DishRows dishes={part.dishes} />;
    case "preview":
      return <PreviewCard preview={part.preview} />;
    case "order":
      return <InlineOrder orderId={part.order_id} />;
    default:
      return null;
  }
}

export function GenieTurn({ message }: { message: GenieMessage }) {
  const streaming = message.status === "streaming";
  return (
    <div className="rise" aria-live={streaming ? "polite" : undefined} aria-busy={streaming}>
      <span className="label">GENIE</span>
      <div className="mt-1 space-y-3 text-ink">
        <ToolTrace steps={message.steps} />
        {message.parts.map((part, i) => (
          <PartView key={i} part={part} />
        ))}
        {message.status === "error" && message.error && <p className="text-chili">{message.error}</p>}
        {message.status === "stopped" && <p className="text-[13px] text-ink-2">Stopped.</p>}
      </div>
    </div>
  );
}
