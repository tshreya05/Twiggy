import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCredits } from "@/lib/credits";
import { PHOTO_SLUGS, dishSlug } from "@/lib/dishPhoto";

describe("dish photos", () => {
  const files = readdirSync("public/dishes").filter((f) => f.endsWith(".webp")).map((f) => f.replace(".webp", ""));

  it("the list of photos matches the files", () => {
    expect([...PHOTO_SLUGS].sort()).toEqual(files.sort());
  });

  it("every photo is credited, with links", () => {
    const credits = parseCredits(readFileSync("public/dishes/CREDITS.md", "utf8"));
    expect(credits.map((c) => dishSlug(c.dish)).sort()).toEqual(files.sort());
    for (const c of credits) {
      expect(c.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:.+\.(jpe?g)$/i);
      expect(c.licence).toMatch(/^CC/);
    }
  });
});
