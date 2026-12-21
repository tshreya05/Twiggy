"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { canSend } from "@/lib/validate";
import { COMPOSER_ID, useGenie } from "@/lib/state/GenieProvider";

const MAX_HEIGHT = 200;

export function Composer() {
  const { draft, setDraft, send, stop, chat } = useGenie();
  const ref = useRef<HTMLTextAreaElement>(null);
  const streaming = chat.streaming;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [draft]);

  function submit() {
    if (streaming || !canSend(draft)) return;
    send(draft);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    submit();
  }

  return (
    <div className="sticky bottom-0 bg-paper pb-3 pt-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2 rounded-md border border-rule bg-paper p-2 shadow-[0_6px_24px_-12px_rgb(30_27_22/0.25)]"
      >
        <textarea
          id={COMPOSER_ID}
          ref={ref}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Tell Genie what you're craving"
          aria-label="Message Genie"
          className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-ink placeholder:text-ink-3 focus:outline-none"
        />
        {streaming ? (
          <button
            type="button"
            onClick={stop}
            aria-label="Stop"
            className="inline-flex h-10 min-w-10 items-center justify-center rounded-sm bg-chili text-paper hover:bg-ink"
          >
            <Icon icon={Square} size={16} />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send"
            disabled={!canSend(draft)}
            className="inline-flex h-10 min-w-10 items-center justify-center rounded-sm bg-chili text-paper hover:bg-ink disabled:cursor-not-allowed disabled:bg-rule disabled:text-ink-2"
          >
            <Icon icon={ArrowUp} size={18} />
          </button>
        )}
      </form>
    </div>
  );
}
