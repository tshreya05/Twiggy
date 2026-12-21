import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSSEDecoder, type SSEMessage } from "@/lib/sse/parse";

const EOLS = ["\n", "\r\n", "\r"] as const;

// Text without line terminators.
const lineText = fc.string({ unit: "binary" }).map((s) => s.replace(/[\r\n\u2028\u2029]/g, " "));
const eventArb = fc.record({
  event: lineText.filter((s) => s.length > 0),
  data: lineText,
});

const caseArb = fc.record({
  events: fc.array(eventArb, { maxLength: 8 }),
  eols: fc.array(fc.constantFrom(...EOLS), { minLength: 3 * 8, maxLength: 3 * 8 }),
  splits: fc.array(fc.nat(), { maxLength: 12 }),
});

function serialise(events: { event: string; data: string }[], eols: readonly string[]): string {
  let k = 0;
  let out = "";
  for (const e of events) {
    for (const line of [`event: ${e.event}`, `data: ${e.data}`]) out += line + eols[k++];
    // A "\r" followed by a blank line ending "\n" would merge into one "\r\n", so avoid that pair.
    let blank = eols[k++];
    if (out.endsWith("\r") && blank === "\n") blank = "\r";
    out += blank;
  }
  return out;
}

function chunkify(text: string, splits: number[]): string[] {
  const cuts = [...new Set(splits.map((n) => (text.length === 0 ? 0 : n % (text.length + 1))))].sort(
    (a, b) => a - b,
  );
  const chunks: string[] = [];
  let prev = 0;
  for (const c of cuts) {
    chunks.push(text.slice(prev, c));
    prev = c;
  }
  chunks.push(text.slice(prev));
  return chunks;
}

function decode(chunks: string[]): SSEMessage[] {
  const d = createSSEDecoder();
  const out: SSEMessage[] = [];
  for (const c of chunks) out.push(...d.push(c));
  out.push(...d.flush());
  return out;
}

describe("SSE parsing", () => {
  // Feature: genie-web-ui, Property 13: SSE parsing is chunking-invariant
  // **Validates: Requirements 8.3, 8.4, 8.5**
  it("emits the same events regardless of chunk boundaries", () => {
    fc.assert(
      fc.property(caseArb, ({ events, eols, splits }) => {
        const text = serialise(events, eols);
        const whole = decode([text]);
        const chunked = decode(chunkify(text, splits));
        expect(chunked).toEqual(whole);
        expect(whole).toEqual(events.map((e) => ({ event: e.event, data: e.data })));
      }),
      { numRuns: 300 },
    );
  });

  // Feature: genie-web-ui, Property 13: SSE parsing is chunking-invariant
  // **Validates: Requirements 8.5**
  it("handles a CRLF split between chunks, and one-character chunks", () => {
    const text = "event: a\r\ndata: 1\r\n\r\nevent: b\rdata: 2\r\r";
    const expected = [
      { event: "a", data: "1" },
      { event: "b", data: "2" },
    ];
    expect(decode(text.split(""))).toEqual(expected);
    expect(decode([text])).toEqual(expected);
  });
});
