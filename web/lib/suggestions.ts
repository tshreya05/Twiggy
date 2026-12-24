import { indiaMinutes } from "@/lib/hours";

/** What people usually eat at this time in India, in words that work in every city. */
export function mealNow(now: Date): string {
  const hour = Math.floor(indiaMinutes(now) / 60);
  if (hour >= 5 && hour < 11) return "What's good for breakfast?";
  if (hour >= 11 && hour < 16) return "Something light for lunch";
  if (hour >= 16 && hour < 19) return "An evening snack";
  if (hour >= 19 && hour < 23) return "What's good for dinner?";
  return "A late-night bite";
}

/** Four things to ask Genie. The first goes by the time. "The usual" needs a past order and "Track" one on the way. */
export function suggestions(hasOrdered: boolean, orderOnTheWay: boolean, now: Date): string[] {
  return [
    mealNow(now),
    "Something spicy under ₹300, quick",
    hasOrdered ? "Get me the usual" : "What should I eat right now?",
    orderOnTheWay ? "Track my order" : "What's the fastest place near me?",
  ];
}
