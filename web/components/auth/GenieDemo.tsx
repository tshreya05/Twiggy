"use client";

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DietMark } from "@/components/food/DietMark";

/**
 * A short, looping Genie exchange for the sign-in page. Real rows from data/twiggy_v1:
 * Dosa Point 35 (R035) in Pune; Kung Pao Chicken (D0860) is blocked for a veg user with a peanut
 * allergy; Schezwan Fried Rice (D0853) is veg, spice 5, ₹272, about 29 min from Pune centre.
 * Decorative: hidden from screen readers. With reduced motion it shows the finished exchange.
 */
const ASK = "Something spicy under ₹300, veg. No peanuts.";
const STEPS = 6; // 0 typing, 1 search, 2 menu, 3 blocked, 4 reply, 5 hold
const STEP_MS = [0, 900, 800, 900, 1100, 3800];

export function GenieDemo() {
  const [typed, setTyped] = useState(0);
  const [step, setStep] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (reduced) return;
    let t: ReturnType<typeof setTimeout>;
    if (step === 0) {
      if (typed < ASK.length) t = setTimeout(() => setTyped((n) => n + 1), 38);
      else t = setTimeout(() => setStep(1), 500);
    } else if (step < STEPS - 1) {
      t = setTimeout(() => setStep((s) => s + 1), STEP_MS[step + 1]);
    } else {
      t = setTimeout(() => {
        setTyped(0);
        setStep(0);
      }, STEP_MS[STEPS - 1]);
    }
    return () => clearTimeout(t);
  }, [typed, step, reduced]);

  const s = reduced ? STEPS : step;
  const text = reduced ? ASK : ASK.slice(0, typed);
  const show = (n: number) => s >= n;

  return (
    <div aria-hidden="true" className="w-full max-w-[460px] select-none rounded-md border border-rule bg-paper shadow-[0_1px_0_var(--rule),0_18px_40px_-24px_rgba(30,27,22,0.35)]">
      <div className="flex items-center justify-between border-b border-rule px-5 py-3">
        <span className="font-display text-[17px] italic text-ink">Genie</span>
        <span className="label text-ink-3">Veg · no peanut · Pune</span>
      </div>

      <div className="flex min-h-[286px] flex-col gap-3.5 px-5 py-4">
        {/* The ask */}
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-md bg-paper-2 px-3.5 py-2.5 text-[15px] leading-snug text-ink">
            {text}
            {s === 0 && <span className="ml-0.5 inline-block h-[1.05em] w-px translate-y-[2px] bg-ink pulse" />}
          </p>
        </div>

        {/* The work, shown as a quiet trace */}
        <ul className="flex flex-col gap-1.5 font-mono text-[12px] leading-relaxed text-ink-2">
          {show(1) && (
            <li className="rise flex items-center gap-2">
              <Check size={13} className="text-veg" strokeWidth={2.25} />
              search_restaurants <span className="text-ink-3">veg · spicy · ≤ ₹300</span>
            </li>
          )}
          {show(2) && (
            <li className="rise flex items-center gap-2">
              <Check size={13} className="text-veg" strokeWidth={2.25} />
              get_menu <span className="text-ink-3">Dosa Point 35</span>
            </li>
          )}
          {show(3) && (
            <li className="rise flex items-center gap-2 text-chili">
              <X size={13} strokeWidth={2.25} />
              <span className="line-through decoration-1">Kung Pao Chicken</span>
              <span>contains peanut</span>
            </li>
          )}
        </ul>

        {/* The answer */}
        {show(4) && (
          <div className="rise flex flex-col gap-3">
            <p className="font-display text-[18px] leading-snug text-ink">
              Schezwan Fried Rice from Dosa Point 35. Fiery, vegetarian, and nothing with peanuts.
            </p>
            <div className="flex items-center justify-between rounded-sm border border-rule px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-[14px] text-ink">
                <DietMark veg /> Schezwan Fried Rice
              </span>
              <span className="tabular flex items-center gap-3 text-[14px] text-ink">
                <span className="text-ink-3">29 min</span>₹272
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
