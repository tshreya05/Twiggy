export interface SSEMessage {
  event: string;
  data: string;
  id?: string;
}

export interface SSEDecoder {
  push(chunk: string): SSEMessage[];
  flush(): SSEMessage[];
}

/** Pure line-buffer state machine for text/event-stream. */
export function createSSEDecoder(): SSEDecoder {
  let buffer = "";
  let pendingCR = false;
  let eventName = "";
  let dataLines: string[] = [];
  let hasData = false;
  let id: string | undefined;

  function handleLine(line: string, out: SSEMessage[]): void {
    if (line === "") {
      if (hasData) {
        const msg: SSEMessage = { event: eventName || "message", data: dataLines.join("\n") };
        if (id !== undefined) msg.id = id;
        out.push(msg);
      }
      eventName = "";
      dataLines = [];
      hasData = false;
      id = undefined;
      return;
    }
    if (line.startsWith(":")) return;
    const i = line.indexOf(":");
    const field = i === -1 ? line : line.slice(0, i);
    let value = i === -1 ? "" : line.slice(i + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") eventName = value;
    else if (field === "data") {
      dataLines.push(value);
      hasData = true;
    } else if (field === "id") id = value;
  }

  return {
    push(chunk: string): SSEMessage[] {
      const out: SSEMessage[] = [];
      if (pendingCR && chunk.length > 0) {
        if (chunk.startsWith("\n")) chunk = chunk.slice(1);
        pendingCR = false;
      }
      buffer += chunk;

      let start = 0;
      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i];
        if (ch === "\n") {
          handleLine(buffer.slice(start, i), out);
          start = i + 1;
        } else if (ch === "\r") {
          handleLine(buffer.slice(start, i), out);
          if (i + 1 < buffer.length) {
            if (buffer[i + 1] === "\n") i++;
          } else {
            pendingCR = true;
          }
          start = i + 1;
        }
      }
      buffer = buffer.slice(start);
      return out;
    },
    flush(): SSEMessage[] {
      // Per the SSE spec, an event without a terminating blank line is discarded.
      buffer = "";
      pendingCR = false;
      eventName = "";
      dataLines = [];
      hasData = false;
      id = undefined;
      return [];
    },
  };
}

export async function* parseSSE(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SSEMessage> {
  const reader = stream.getReader();
  const text = new TextDecoder("utf-8");
  const decoder = createSSEDecoder();
  const onAbort = () => {
    reader.cancel().catch(() => {});
  };
  if (signal?.aborted) {
    onAbort();
    reader.releaseLock();
    return;
  }
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    while (true) {
      let result: ReadableStreamReadResult<Uint8Array>;
      try {
        result = await reader.read();
      } catch (err) {
        if (signal?.aborted) return;
        throw err;
      }
      if (signal?.aborted) return;
      if (result.done) break;
      for (const msg of decoder.push(text.decode(result.value, { stream: true }))) yield msg;
    }
    const tail = text.decode();
    if (tail) for (const msg of decoder.push(tail)) yield msg;
    for (const msg of decoder.flush()) yield msg;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    if (signal?.aborted) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
