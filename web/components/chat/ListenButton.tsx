"use client";

import { LoaderCircle, Square, Volume2 } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { useGenie } from "@/lib/state/GenieProvider";

/** Reads Genie's latest reply aloud, or stops it. Hidden when the server has no voice. */
export function ListenButton() {
  const { speech, chat } = useGenie();
  const { state, problem } = speech;
  if (state === "off" || !chat.conversationId) return null;
  const id = chat.conversationId;
  const active = state !== "idle";
  return (
    <>
      <button
        type="button"
        onClick={() => (active ? speech.stop() : void speech.speak(id))}
        aria-label={active ? "Stop reading aloud" : "Listen to this reply"}
        className="inline-flex min-h-8 items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink"
      >
        <Icon
          icon={state === "loading" ? LoaderCircle : state === "playing" ? Square : Volume2}
          size={15}
          className={state === "loading" ? "motion-safe:animate-spin" : ""}
        />
        {active ? "Stop" : "Listen"}
      </button>
      {problem && (
        <span role="status" className="text-[13px] text-ink-2">
          {problem}
        </span>
      )}
    </>
  );
}
