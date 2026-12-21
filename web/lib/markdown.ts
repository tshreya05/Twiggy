/** Minimal, safe markdown subset: paragraphs, ul, ol, **strong**. Never throws. */
export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "br" };

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] };

const UL = /^[-*] (.*)$/;
const OL = /^\d+\. (.*)$/;

function pushText(out: Inline[], v: string): void {
  if (!v) return;
  const last = out[out.length - 1];
  if (last && last.t === "text") last.v += v;
  else out.push({ t: "text", v });
}

/** Inline parse of a single line: closed `**x**` becomes strong, otherwise literal. */
function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  while (i < line.length) {
    const open = line.indexOf("**", i);
    if (open === -1) {
      pushText(out, line.slice(i));
      break;
    }
    const close = line.indexOf("**", open + 2);
    if (close === -1 || close === open + 2) {
      // unclosed (or empty) pair stays literal
      pushText(out, line.slice(i, open + 2));
      i = open + 2;
      continue;
    }
    pushText(out, line.slice(i, open));
    out.push({ t: "strong", c: [{ t: "text", v: line.slice(open + 2, close) }] });
    i = close + 2;
  }
  return out;
}

function paragraph(lines: string[]): Block {
  const c: Inline[] = [];
  lines.forEach((l, idx) => {
    if (idx > 0) c.push({ t: "br" });
    c.push(...parseInline(l));
  });
  return { t: "p", c };
}

export function parseMarkdown(src: string): Block[] {
  try {
    const blocks: Block[] = [];
    const text = typeof src === "string" ? src.replace(/\r\n?/g, "\n") : "";
    for (const chunk of text.split(/\n[ \t]*(?:\n[ \t]*)+/)) {
      const lines = chunk.split("\n").filter((l) => l.trim() !== "");
      let para: string[] = [];
      let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
      const flushPara = () => {
        if (para.length) blocks.push(paragraph(para));
        para = [];
      };
      const flushList = () => {
        if (list) blocks.push(list);
        list = null;
      };
      for (const line of lines) {
        const u = UL.exec(line);
        const o = u ? null : OL.exec(line);
        const m = u ?? o;
        if (m) {
          const kind = u ? "ul" : "ol";
          flushPara();
          if (list && (list as { t: string }).t !== kind) flushList();
          if (!list) list = { t: kind, items: [] };
          (list as { items: Inline[][] }).items.push(parseInline(m[1]));
        } else {
          flushList();
          para.push(line);
        }
      }
      flushList();
      flushPara();
    }
    return blocks;
  } catch {
    return [{ t: "p", c: [{ t: "text", v: String(src ?? "") }] }];
  }
}
