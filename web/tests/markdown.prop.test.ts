import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseMarkdown, type Inline } from "../lib/markdown";
import { Markdown } from "../components/chat/Markdown";

const TOKENS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "&amp;",
  "<",
  ">",
  "&",
  "**",
  "**bold**",
  "- ",
  "* ",
  "1. ",
  "\n",
  "\n\n",
  "\r\n",
  " ",
  "word",
];
const mdArb = fc
  .array(fc.oneof(fc.constantFrom(...TOKENS), fc.string({ maxLength: 8 })), { maxLength: 30 })
  .map((a) => a.join(""));

function leaves(nodes: Inline[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.t === "text") out.push(n.v);
    else if (n.t === "strong") leaves(n.c, out);
    else if (n.t !== "br") throw new Error("unexpected inline node " + JSON.stringify(n));
  }
  return out;
}

function allLeaves(src: string): string {
  const out: string[] = [];
  for (const b of parseMarkdown(src)) {
    if (b.t === "p") leaves(b.c, out);
    else if (b.t === "ul" || b.t === "ol") b.items.forEach((it) => leaves(it, out));
    else throw new Error("unexpected block " + JSON.stringify(b));
  }
  return out.join("");
}

// Characters that only recognised markers (list prefixes, **, separators) may remove.
const MARKER_CHARS = /[*\-.\d\s]/g;
const strip = (s: string) => s.replace(MARKER_CHARS, "");
const count = (s: string, ch: string) => s.split(ch).length - 1;

describe("markdown", () => {
  // Feature: genie-web-ui, Property 8: Markdown never produces HTML and keeps text
  it("Property 8: only safe nodes; text and <>& preserved", () => {
    // **Validates: Requirements 6.6, 6.7, 11.3**
    fc.assert(
      fc.property(mdArb, (s) => {
        const text = allLeaves(s);
        expect(strip(text)).toBe(strip(s));
        for (const ch of ["<", ">", "&"]) expect(count(text, ch)).toBe(count(s, ch));
      }),
      { numRuns: 200 },
    );
  });

  // Feature: genie-web-ui, Property 8: Markdown never produces HTML and keeps text
  it("Property 8: rendered output escapes markup", () => {
    // **Validates: Requirements 6.6, 6.7, 11.3**
    fc.assert(
      fc.property(mdArb, (s) => {
        const html = renderToStaticMarkup(createElement(Markdown, { text: s }));
        const tags = html.match(/<\/?[a-zA-Z][^>]*>/g) ?? [];
        for (const t of tags) expect(t).toMatch(/^<\/?(p|ul|ol|li|strong|br)\s*\/?>$/);
        if (s.includes("<script>")) expect(html).toContain("&lt;script&gt;");
      }),
      { numRuns: 200 },
    );
  });
});
