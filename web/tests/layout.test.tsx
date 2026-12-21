import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Page } from "@/components/layout/Page";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/** Every page file under app/(app), except the chat screen, which has its own two-column layout. */
function pageFiles(dir = join(process.cwd(), "app", "(app)")): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return pageFiles(p);
    return name === "page.tsx" && dir !== join(process.cwd(), "app", "(app)") ? [p] : [];
  });
}

/** Render into a detached node and return it (the project's tests use react-dom directly). */
function mount(ui: React.ReactElement): HTMLElement {
  const host = document.createElement("div");
  act(() => createRoot(host).render(ui));
  return host;
}

describe("strict page layout", () => {
  const files = pageFiles();

  it("finds the signed-in pages", () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
  });

  it.each(files)("%s uses the shared Page frame and sets no width, centring or side padding of its own", (file) => {
    const src = readFileSync(file, "utf8");
    expect(src).toMatch(/<Page[\s>]/);
    // Page edges (width, centring, the scroll container, side padding) come only from <Page>.
    expect(src).not.toMatch(/max-w-|mx-auto|<main[\s>]|\bpx-\d/);
  });

  it("renders one header: back link, title, subtitle, then content", () => {
    const host = mount(
      <Page title="Your orders" subtitle="Newest first" back={{ href: "/", label: "Back to Genie" }}>
        <p>content</p>
      </Page>,
    );
    const main = host.querySelector("main")!;
    const header = main.querySelector("header")!;
    expect([...header.children].map((el) => el.tagName)).toEqual(["A", "H1", "P"]);
    expect(header.querySelector("h1")!.textContent).toBe("Your orders");
    expect(header.querySelector("a")!.getAttribute("href")).toBe("/");
    expect(main.firstElementChild!.className).toContain("max-w-[680px]");
  });

  it("uses the one page width, shared with the chat column", () => {
    const host = mount(<Page title="Profile">x</Page>);
    expect(host.querySelector("main")!.firstElementChild!.className).toContain("max-w-[680px]");
  });
});
