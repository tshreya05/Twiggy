export type Intent =
  | "track"
  | "usual"
  | "peanut"
  | "spicy"
  | "dinner"
  | "two"
  | "confirm"
  | "fallback";

type Rule = [Intent, (text: string) => boolean];

// "peanut" counts only when it is not directly preceded by the word "no".
const PEANUT = /(?<!\bno\s+)\bpeanuts?\b/;

/** Intents in priority order. The first match wins. */
const RULES: Rule[] = [
  ["track", (t) => /\btrack\b/.test(t) || /\bwhere is my order\b/.test(t)],
  ["usual", (t) => /\busual\b/.test(t) || /\blast week\b/.test(t) || /\breorder\b/.test(t)],
  ["peanut", (t) => PEANUT.test(t)],
  ["spicy", (t) => /\bspicy\b/.test(t)],
  ["dinner", (t) => /\bdinner\b/.test(t) || /\bno dairy\b/.test(t)],
  ["two", (t) => /\btwo\b/.test(t)],
  ["confirm", (t) => /\byes\b/.test(t) || /\bpreview\b/.test(t) || /\bconfirm\b/.test(t)],
];

/** Matches a chat message to an intent by case-insensitive whole words. */
export function matchIntent(text: string): Intent {
  const t = text.toLowerCase();
  for (const [intent, test] of RULES) if (test(t)) return intent;
  return "fallback";
}
