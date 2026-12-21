"use client";

import { useEffect, useRef } from "react";
import { PAGE_WIDTH } from "@/components/layout/Page";
import { Composer } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import { GenieTurn } from "@/components/chat/GenieTurn";
import { UserMessage } from "@/components/chat/UserMessage";
import { isNearBottom } from "@/lib/scroll";
import { useGenie } from "@/lib/state/GenieProvider";

export function ChatColumn() {
  const { chat } = useGenie();
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  function onScroll() {
    const el = scroller.current;
    if (el) nearBottom.current = isNearBottom(el.scrollTop, el.clientHeight, el.scrollHeight);
  }

  // Runs after every chat update; follows the content only if the user was near the bottom.
  useEffect(() => {
    const el = scroller.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      role="log"
      aria-label="Conversation"
      className="quiet-scroll h-full min-h-0 overflow-y-auto px-4 md:px-6"
    >
      <div className={`mx-auto flex min-h-full ${PAGE_WIDTH} flex-col`}>
        <div className="flex-1 space-y-6 py-6">
          {chat.messages.length === 0 ? (
            <EmptyState />
          ) : (
            chat.messages.map((m) =>
              m.role === "user" ? <UserMessage key={m.id} text={m.text} /> : <GenieTurn key={m.id} message={m} />,
            )
          )}
        </div>
        <Composer />
      </div>
    </div>
  );
}
