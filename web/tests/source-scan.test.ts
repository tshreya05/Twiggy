import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Validates: Requirements 1.8, 2.10, 2.12, 2.14, 2.15, 4.5, 8.2, 20.1

const root = path.resolve(__dirname, "..");
const SKIP = new Set(["node_modules", ".next"]);
const TEXT_EXT = /\.(tsx?|jsx?|mjs|cjs|css|json|md|mdx|html|svg)$/i;

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (TEXT_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

function filesIn(dirs: string[]): { file: string; text: string }[] {
  return dirs
    .flatMap((d) => walk(path.join(root, d)))
    .map((file) => ({ file: path.relative(root, file), text: fs.readFileSync(file, "utf8") }));
}

// Built from fragments and escapes so this file never matches its own patterns.
const forbidden: string[] = [
  "dangerouslySet" + "InnerHTML",
  "Event" + "Source",
  "text-" + "saffron",
  "bg-" + "gradient",
  "\u2713",
  "\u2715",
];

describe("source scan", () => {
  const all = filesIn(["app", "components", "lib"]);

  it.each(forbidden)("no source file under app/, components/ or lib/ contains %j", (needle) => {
    const hits = all.filter((f) => f.text.includes(needle)).map((f) => f.file);
    expect(hits).toEqual([]);
  });

  it("no file under app/ or components/ imports lib/api/mock", () => {
    const importMock = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["'][^"']*lib\/api\/mock[^"']*["']/;
    const hits = filesIn(["app", "components"])
      .filter((f) => importMock.test(f.text))
      .map((f) => f.file);
    expect(hits).toEqual([]);
  });
});
