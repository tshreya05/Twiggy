import { useEffect, useState } from "react";

export const SLOW_MS = 10_000;
export const VERY_SLOW_MS = 30_000;

export type WaitStage = "normal" | "slow" | "verySlow";

/** How long we have been waiting. The clock restarts when `since` changes and stops when `waiting` is false. */
export function useWaitStage(waiting: boolean, since: unknown): WaitStage {
  const [stage, setStage] = useState<WaitStage>("normal");
  useEffect(() => {
    setStage("normal");
    if (!waiting) return;
    const slow = setTimeout(() => setStage("slow"), SLOW_MS);
    const verySlow = setTimeout(() => setStage("verySlow"), VERY_SLOW_MS);
    return () => {
      clearTimeout(slow);
      clearTimeout(verySlow);
    };
  }, [waiting, since]);
  return stage;
}
