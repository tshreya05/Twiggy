import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSSEDecoder } from "@/lib/sse/parse";

const noNl = fc.string().map((s) => s.replace(/[\r\n]/g, ""));
const lines = fc.array(noNl, { minLength: 1, maxLength: 6 });
const name = fc.option(
  fc.string({ minLength: 1 }).map((s) => s.replace(/[\r\n]/g, "x")),
  { nil: undefined },
);

describe("SSE decoder", () => {
  // Feature: genie-web-ui, Property 14: SSE multi-line data, defaults and comments
  it("Property 14: multi-line data, default event name, comments ignored", () => {
    fc.assert(
      fc.property(
        lines,
        name,
        fc.array(noNl, { maxLength: 8 }),
        fc.array(fc.nat(), { maxLength: 8 }),
        (dataLines, evName, comments, positions) => {
          const out: string[] = [];
          if (evName !== undefined) out.push(`event: ${evName}`);
          for (const d of dataLines) out.push(`data: ${d}`);
          comments.forEach((c, i) => {
            const pos = (positions[i] ?? 0) % (out.length + 1);
            out.splice(pos, 0, `:${c}`);
          });
          const wire = out.join("\n") + "\n\n";
          const msgs = createSSEDecoder().push(wire);
          expect(msgs).toHaveLength(1);
          expect(msgs[0].data).toBe(dataLines.join("\n"));
          expect(msgs[0].event).toBe(evName ?? "message");
        },
      ),
      { numRuns: 300 },
    );
  });
});
