import type { ChatEvent } from "../api/client";
import type { SSEMessage } from "../sse/parse";
import { parseSSE } from "../sse/parse";

const KNOWN: ReadonlySet<string> = new Set([
  "conversation",
  "text_delta",
  "tool_start",
  "tool_end",
  "restaurants",
  "dishes",
  "cart",
  "preview_ready",
  "order",
  "error",
  "done",
]);

/**
 * Converts one SSE message into a typed ChatEvent.
 * Returns null for unknown event names, invalid JSON, or a payload that is not a JSON object.
 */
export function toChatEvent(msg: SSEMessage): ChatEvent | null {
  if (!KNOWN.has(msg.event)) return null;
  let data: unknown;
  try {
    data = JSON.parse(msg.data);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  return { event: msg.event, data } as ChatEvent;
}

/** Decodes an SSE byte stream into ChatEvents, skipping invalid events. */
export async function* chatEvents(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent> {
  for await (const msg of parseSSE(stream, signal)) {
    const ev = toChatEvent(msg);
    if (ev) yield ev;
  }
}
