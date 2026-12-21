import { Fragment, type ReactNode } from "react";
import { parseMarkdown, type Inline } from "@/lib/markdown";

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((n, i) => {
    if (n.t === "text") return <Fragment key={i}>{n.v}</Fragment>;
    if (n.t === "br") return <br key={i} />;
    return <strong key={i}>{renderInline(n.c)}</strong>;
  });
}

export function Markdown({ text }: { text: string }) {
  const blocks = parseMarkdown(text);
  return (
    <>
      {blocks.map((b, i) => {
        if (b.t === "p") return <p key={i}>{renderInline(b.c)}</p>;
        const items = b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>);
        return b.t === "ul" ? <ul key={i}>{items}</ul> : <ol key={i}>{items}</ol>;
      })}
    </>
  );
}
