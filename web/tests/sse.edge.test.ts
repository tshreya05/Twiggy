import { describe, expect, it } from "vitest";
import { parseSSE, type SSEMessage } from "../lib/sse/parse";

const enc = new TextEncoder();

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < chunks.length) c.enqueue(enc.encode(chunks[i++]));
      else c.close();
    },
  });
}

async function collect(it: AsyncIterable<SSEMessage>): Promise<SSEMessage[]> {
  const out: SSEMessage[] = [];
  for await (const m of it) out.push(m);
  return out;
}

/** Minimal JSON-skipping consumer, same rule as the typed consumer (Req 8.8). */
async function* jsonOnly(it: AsyncIterable<SSEMessage>) {
  for await (const m of it) {
    try {
      yield { event: m.event, data: JSON.parse(m.data) as unknown };
    } catch {
      /* skip */
    }
  }
}

describe("SSE edge cases", () => {
  // Validates: Requirement 8.8
  // Note: lib/chat/events.ts did not exist when written, so the JSON-skipping rule is
  // exercised through an equivalent local consumer on top of parseSSE.
  it("skips events whose data is not JSON and keeps the rest", async () => {
    const s = streamOf([
      'event: text_delta\ndata: {"text":"a"}\n\n',
      "event: text_delta\ndata: not json\n\n",
      'event: done\ndata: {}\n\n',
    ]);
    const got: { event: string; data: unknown }[] = [];
    for await (const m of jsonOnly(parseSSE(s))) got.push(m);
    expect(got).toEqual([
      { event: "text_delta", data: { text: "a" } },
      { event: "done", data: {} },
    ]);
  });

  // Validates: Requirement 8.9
  it("stops reading and releases the reader on abort mid-stream", async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('event: text_delta\ndata: {"text":"a"}\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });
    const ctrl = new AbortController();
    const got: SSEMessage[] = [];
    const run = (async () => {
      for await (const m of parseSSE(stream, ctrl.signal)) {
        got.push(m);
        ctrl.abort();
      }
    })();
    await run;
    expect(got).toHaveLength(1);
    expect(cancelled).toBe(true);
    expect(stream.locked).toBe(false);
  });

  // Validates: Requirement 8.10
  it("drops an unterminated final event", async () => {
    const s = streamOf([
      'event: text_delta\ndata: {"text":"a"}\n\n',
      'event: text_delta\ndata: {"text":"b"}\n',
    ]);
    const got = await collect(parseSSE(s));
    expect(got.map((m) => m.data)).toEqual(['{"text":"a"}']);
  });
});
