const HOURS = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;
const DAY = 24 * 60;

/** Minutes since midnight in India, wherever the browser is. */
export function indiaMinutes(now: Date): number {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % DAY;
}

/** 1080 → "6 pm", 630 → "10:30 am". */
function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/**
 * A restaurant's usual hours ("18:00-02:00") in words, and when it opens if it is outside them now. Only a guide: whether
 * it takes orders is `is_open`. Null when there are no hours to show.
 */
export function usualHours(openHours: string | undefined, now: Date): { hours: string; opens: string | null } | null {
  const m = HOURS.exec(openHours?.trim() ?? "");
  if (!m) return null;
  const from = Number(m[1]) * 60 + Number(m[2]);
  const to = Number(m[3]) * 60 + Number(m[4]);
  const t = indiaMinutes(now);
  const within = from === to || (from < to ? t >= from && t < to : t >= from || t < to); // the last: past midnight
  return { hours: `${clock(from)} to ${clock(to)}`, opens: within ? null : clock(from) };
}
