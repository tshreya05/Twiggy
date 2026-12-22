import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Page } from "@/components/layout/Page";
import { parseCredits } from "@/lib/credits";

export const dynamic = "force-static"; // the credits file is read once, at build time

export default function CreditsPage() {
  const credits = parseCredits(readFileSync(join(process.cwd(), "public", "dishes", "CREDITS.md"), "utf8"));
  return (
    <Page
      title="Photo credits"
      subtitle="Dish photos are from Wikimedia Commons, cropped and resized."
      back={{ href: "/profile", label: "Back to profile" }}
    >
      <ul className="divide-y divide-rule border-y border-rule">
        {credits.map((c) => (
          <li key={c.dish} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
            <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2">
              {c.dish}
            </a>
            <span className="min-w-0 flex-1 text-[13px] text-ink-2">{c.author}</span>
            <a href={c.licenceUrl} target="_blank" rel="noreferrer" className="text-[13px] text-ink-2 underline">
              {c.licence}
            </a>
          </li>
        ))}
      </ul>
    </Page>
  );
}
