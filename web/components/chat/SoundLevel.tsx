"use client";

import { useEffect, useRef, useState } from "react";
import { MicOff } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

const BARS = [0.55, 0.8, 1, 0.8, 0.55]; // the middle bar moves most
const EVERY_MS = 80;
const HEARD = 0.12; // louder than a quiet room
const QUIET_MS = 4000;

/** Bars that move with the user's voice, and a warning when nothing has been heard for a few seconds. */
export function SoundLevel({ level }: { level: () => number | null }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const [measured, setMeasured] = useState(false);
  const [silent, setSilent] = useState(false);

  useEffect(() => {
    let quiet = 0;
    let everHeard = false;
    const id = setInterval(() => {
      const now = level();
      if (now === null) return; // this browser can't measure sound, so claim nothing
      setMeasured(true);
      if (now >= HEARD) everHeard = true;
      quiet = everHeard ? 0 : quiet + EVERY_MS;
      setSilent(quiet >= QUIET_MS);
      bars.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleY(${Math.max(0.15, now * BARS[i]!)})`;
      });
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [level]);

  return (
    <>
      <span aria-hidden="true" className={`h-5 items-center gap-[3px] ${measured ? "inline-flex" : "hidden"}`}>
        {BARS.map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              bars.current[i] = el;
            }}
            className="h-full w-[3px] rounded-full bg-chili transition-transform duration-75"
            style={{ transform: "scaleY(0.15)" }}
          />
        ))}
      </span>
      {silent && (
        <span role="status" className="inline-flex items-center gap-1 text-chili">
          <Icon icon={MicOff} size={14} />
          I can&apos;t hear you. Speak up, or check your microphone.
        </span>
      )}
    </>
  );
}
