"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";

export type SpeechState = "off" | "idle" | "loading" | "playing";

export interface Speech {
  state: SpeechState;
  problem: string | null;
  speak(conversationId: string): Promise<void>;
  stop(): void;
  /** Call from a tap or key press: Safari only lets a page play sound later if it already played some then. */
  prime(): void;
}

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
const FAILED = "The reply couldn't be read aloud. You can read it here.";

/** Plays Genie's latest reply. One player for the page, so two replies never talk over each other. */
export function useSpeech(): Speech {
  const [state, setState] = useState<SpeechState>("off");
  const [problem, setProblem] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const latest = useRef(0); // anything older than this has been stopped or replaced

  useEffect(() => {
    let live = true;
    const audio = new Audio();
    player.current = audio;
    Promise.resolve(getApi().voiceEnabled())
      .then((on) => {
        if (on && live) setState("idle");
      })
      .catch(() => {
        /* replies stay as text */
      });
    return () => {
      live = false;
      latest.current += 1;
      audio.pause();
    };
  }, []);

  const stop = useCallback(() => {
    latest.current += 1;
    player.current?.pause();
    setState((s) => (s === "off" ? s : "idle"));
  }, []);

  const prime = useCallback(() => {
    const audio = player.current;
    if (!audio) return;
    audio.src = SILENCE;
    audio.play()?.catch(() => {
      /* not allowed here; the Listen button still works */
    });
  }, []);

  const speak = useCallback(async (conversationId: string) => {
    const audio = player.current;
    if (!audio) return;
    const mine = (latest.current += 1);
    const current = () => latest.current === mine;
    setProblem(null);
    setState("loading");
    try {
      const url = await getApi().speakReply(conversationId);
      if (!current()) return;
      audio.onended = () => {
        if (current()) setState("idle");
      };
      audio.src = url;
      await audio.play();
      if (current()) setState("playing");
    } catch (err) {
      if (!current()) return;
      setState("idle");
      // The browser refused to start sound by itself: Listen is right there, so say nothing.
      if ((err as { name?: string } | null)?.name === "NotAllowedError") return;
      const e = err instanceof ApiError ? err : null;
      setProblem(e && (e.status === undefined || e.status < 500) ? e.message : FAILED);
    }
  }, []);

  return useMemo(() => ({ state, problem, speak, stop, prime }), [state, problem, speak, stop, prime]);
}
