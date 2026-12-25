"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import { MAX_SECONDS, canRecord, micProblem, startRecording, type Recording } from "@/lib/recorder";

export type VoiceState = "off" | "idle" | "starting" | "listening" | "working";

const UNAVAILABLE = "Voice isn't available right now. You can type your message instead.";

/** Records, sends the clip to be turned into text, and hands the text to `onText`. It never sends a message. */
export function useVoice(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("off");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const recording = useRef<Recording | null>(null);
  const live = useRef(true);
  const deliver = useRef(onText);
  deliver.current = onText;

  useEffect(() => {
    live.current = true;
    if (canRecord()) {
      getApi()
        .voiceEnabled()
        .then((on) => {
          if (on && live.current) setState("idle");
        })
        .catch(() => {
          /* no microphone button; typing works as always */
        });
    }
    return () => {
      live.current = false;
      recording.current?.cancel();
      recording.current = null;
    };
  }, []);

  const start = useCallback(async () => {
    setProblem(null);
    setSeconds(0);
    setState("starting");
    try {
      const r = await startRecording();
      if (!live.current) return r.cancel(); // left the page while the browser was asking
      recording.current = r;
      setState("listening");
    } catch (err) {
      if (!live.current) return;
      setProblem(micProblem(err));
      setState("idle");
    }
  }, []);

  const cancel = useCallback(() => {
    recording.current?.cancel();
    recording.current = null;
    setState("idle");
  }, []);

  const finish = useCallback(async () => {
    const r = recording.current;
    if (!r) return;
    recording.current = null; // a second tap, or the time limit, does nothing
    setState("working");
    try {
      const clip = await r.stop();
      const text = clip && (await getApi().transcribe(clip));
      if (!live.current) return;
      if (text) deliver.current(text);
      else setProblem("That was too short. Tap the microphone, speak, then tap it again.");
    } catch (err) {
      if (!live.current) return;
      // A 5xx carries a general message; this one says what to do instead.
      const e = err instanceof ApiError ? err : null;
      setProblem(e && (e.status === undefined || e.status < 500) ? e.message : UNAVAILABLE);
    }
    setState("idle");
  }, []);

  const level = useCallback(() => recording.current?.level() ?? null, []);

  useEffect(() => {
    if (state !== "listening") return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [state]);

  useEffect(() => {
    if (state === "listening" && seconds >= MAX_SECONDS) void finish();
  }, [state, seconds, finish]);

  return { state, seconds, problem, level, start, finish, cancel, clearProblem: () => setProblem(null) };
}
