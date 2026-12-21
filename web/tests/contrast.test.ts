import { describe, expect, it } from "vitest";

// Validates: Requirements 1.8, 2.10, 2.12, 2.14, 2.15, 8.2

const tokens = {
  paper: "#F7F3EC",
  "paper-2": "#EFE8DC",
  ink: "#1E1B16",
  "ink-2": "#5C554A",
  "ink-3": "#736B5D",
  chili: "#B3361C",
  "saffron-tint": "#F3E3C4",
} as const;

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminance(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

type Token = keyof typeof tokens;
const pairs: [text: Token, background: Token][] = [
  ["ink", "paper"],
  ["ink-2", "paper"],
  ["ink-3", "paper"],
  ["ink", "paper-2"],
  ["ink-2", "paper-2"],
  ["ink", "saffron-tint"],
  ["paper", "chili"],
  ["chili", "paper"],
];

describe("WCAG contrast", () => {
  it("computes known reference ratios", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it.each(pairs)("%s on %s is at least 4.5:1", (text, background) => {
    expect(contrastRatio(tokens[text], tokens[background])).toBeGreaterThanOrEqual(4.5);
  });
});
