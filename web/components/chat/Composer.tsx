"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, Check, LoaderCircle, Mic, Square, X } from "lucide-react";
import { SoundLevel } from "@/components/chat/SoundLevel";
import { Icon } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { formatCountdown } from "@/lib/countdown";
import { MAX_SECONDS } from "@/lib/recorder";
import { useVoice } from "@/lib/useVoice";
import { canSend } from "@/lib/validate";
import { COMPOSER_ID, useGenie } from "@/lib/state/GenieProvider";

const MAX_HEIGHT = 200;
const MAX_MESSAGE = 2000; // the server's limit

export function Composer() {
  const { draft, setDraft, send, stop, chat, speech } = useGenie();
  const dictated = useRef(false); // the box holds spoken words, so the reply is spoken too
  const ref = useRef<HTMLTextAreaElement>(null);
  const streaming = chat.streaming;
  const latestDraft = useRef(draft);
  latestDraft.current = draft;

  // Spoken words go into the box, after anything already typed. The user reads them and presses Send.
  const voice = useVoice((text) => {
    dictated.current = true;
    const typed = latestDraft.current.trimEnd();
    setDraft((typed ? `${typed} ${text}` : text).slice(0, MAX_MESSAGE));
    ref.current?.focus();
  });
  const listening = voice.state === "listening";
  const busy = voice.state === "starting" || voice.state === "working";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [draft, voice.state]); // the discard button makes the box narrower

  function submit() {
    if (streaming || !canSend(draft)) return;
    if (listening) voice.cancel();
    voice.clearProblem();
    send(draft, dictated.current);
    dictated.current = false;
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
          onChange={(e) => {
            if (!e.target.value.trim()) dictated.current = false; // cleared: whatever follows is typed
            setDraft(e.target.value);
          }}
          onKeyDown={onKeyDown}
          placeholder={
            listening ? "Listening…" : voice.state === "working" ? "Writing what you said…" : "Tell Genie what you're craving"
          }
          aria-label="Message Genie"
          className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-ink placeholder:text-ink-3 focus:outline-none"
        />
        {listening && (
          <button
            type="button"
            onClick={voice.cancel}
            aria-label="Discard recording"
            className="inline-flex h-10 min-w-10 items-center justify-center rounded-sm text-ink-2 hover:text-ink"
          >
            <Icon icon={X} size={18} />
          </button>
        )}
        {voice.state !== "off" && (
          <button
            type="button"
            disabled={busy}
            aria-label={listening ? "Finish recording" : "Speak your message"}
            onClick={() => {
              speech.stop(); // or the microphone would hear Genie
              void (listening ? voice.finish() : voice.start());
            }}
            className={`inline-flex h-10 min-w-10 items-center justify-center rounded-sm border ${
              listening ? "border-chili bg-chili text-paper hover:bg-ink" : "border-rule text-ink hover:border-ink disabled:text-ink-3"
            }`}
          >
            <Icon
              icon={busy ? LoaderCircle : listening ? Check : Mic}
              size={18}
              className={busy ? "motion-safe:animate-spin" : ""}
            />
          </button>
        )}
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
      {/* Screen readers hear each change of state, not every second. */}
      <p role="status" className="sr-only">
        {listening ? "Listening" : voice.state === "working" ? "Turning speech into text" : ""}
      </p>
      {(listening || busy) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums text-ink-2">
          {listening && <SoundLevel level={voice.level} />}
          <p aria-hidden="true">
            {voice.state === "starting" && "Allow the microphone to speak. "}
            {listening &&
              `Speak now, ${formatCountdown((MAX_SECONDS - voice.seconds) * 1000)} left. Tap the tick and your words appear in the box. `}
            {voice.state === "working" ? "Turning speech into text…" : "Audio goes to Sarvam AI to become text."}
          </p>
        </div>
      )}
      {voice.problem && (
        <Notice tone="error" className="mt-2">
          {voice.problem}
        </Notice>
      )}
    </div>
  );
}
