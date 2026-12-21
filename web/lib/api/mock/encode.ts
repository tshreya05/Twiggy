import type { ChatEvent } from "../client";

/** Encodes one event as a text/event-stream frame. */
function frame(ev: { event: string; data: unknown }): string {
  return `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
}

/** Encodes events as SSE text. */
export function encodeSSE(events: Iterable<{ event: string; data: unknown }>): string {
  let out = "";
  for (const ev of events) out += frame(ev);
  return out;
}

const CHUNK_SIZES = [1, 3, 7, 2, 13, 5, 29, 4, 11];

/**
 * Turns events into a byte stream, splitting the encoded bytes at varied
 * boundaries (including mid-event and mid-UTF-8 sequences) on purpose.
 */
export function toByteStream(
  events: AsyncIterable<ChatEvent | { event: string; data: unknown }>,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = events[Symbol.asyncIterator]();
  let pending: Uint8Array = new Uint8Array(0);
  let n = 0;
  let finished = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (pending.length === 0 && !finished) {
        const next = await iterator.next();
        if (next.done) finished = true;
        else pending = encoder.encode(frame(next.value));
      }
      if (pending.length === 0) {
        controller.close();
        return;
      }
      const size = Math.min(CHUNK_SIZES[n++ % CHUNK_SIZES.length], pending.length);
      controller.enqueue(pending.slice(0, size));
      pending = pending.slice(size);
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}
