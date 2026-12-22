"use client";

import { useEffect, useRef } from "react";
import { PAGE_WIDTH } from "@/components/layout/Page";
import { Composer } from "@/components/chat/Composer";
import { EmptyState } from "@/components/chat/EmptyState";
import { ListenButton } from "@/components/chat/ListenButton";
import { GenieTurn } from "@/components/chat/GenieTurn";
import { UserMessage } from "@/components/chat/UserMessage";
import { followTo } from "@/lib/scroll";
import { useGenie } from "@/lib/state/GenieProvider";

export function ChatColumn() {
  const { chat } = useGenie();
  const scroller = useRef<HTMLDivElement>(null);
  const lastUser = useRef<HTMLDivElement>(null);
  const placedAt = useRef(0); // where this component last scrolled to
  const following = useRef(true);
  const lastUserId = chat.messages.findLast((m) => m.role === "user")?.id;

  function onScroll() {
    const el = scroller.current;
    if (el && Math.abs(el.scrollTop - placedAt.current) > 2) following.current = false; // the user scrolled
  }

  useEffect(() => {
    following.current = true; // a new message: show it and its reply
  }, [lastUserId]);

  // Runs after every chat update, until the user scrolls somewhere themself.
  useEffect(() => {
    const el = scroller.current;
    const msg = lastUser.current;
    if (!el || !msg || !following.current) return;
    const top = msg.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    el.scrollTop = followTo(top, el.clientHeight, el.scrollHeight);
    placedAt.current = el.scrollTop;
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
              m.role === "user" ? (
                <div key={m.id} ref={m.id === lastUserId ? lastUser : undefined}>
                  <UserMessage text={m.text} />
                </div>
              ) : (
                <GenieTurn
                  key={m.id}
                  message={m}
                  action={m.status === "done" && m.id === chat.messages.at(-1)?.id ? <ListenButton /> : undefined}
                />
              ),
            )
          )}
        </div>
        <Composer />
      </div>
    </div>
  );
}
