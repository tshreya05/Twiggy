import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The one frame every signed-in page (except the chat, which has its own two columns) uses.
 *
 * Layout rules, so pages can't drift apart:
 * - side padding 16px on phones, 24px from md; top 32px, 40px from md; bottom 64px;
 * - one width for every page: 680px, the same as the chat column, so content never jumps sideways between pages;
 * - one header: optional back link, a 28px title, an optional subtitle, then content 32px below.
 */
export const PAGE_WIDTH = "max-w-[680px]";

export interface PageProps {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  children: ReactNode;
}

export function Page({
  title,
  subtitle,
  back,
  children,
}: PageProps) {
  return (
    <main className="quiet-scroll h-full overflow-y-auto">
      <div
        className={`mx-auto w-full ${PAGE_WIDTH} px-4 pb-16 pt-8 md:px-6 md:pt-10`}
      >
        <header>
          {back && (
            <Link
              href={back.href}
              className="mb-4 inline-block text-[13px] text-ink-2 underline hover:text-ink"
            >
              {back.label}
            </Link>
          )}
          <h1 className="font-display text-[28px] leading-tight text-ink">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-[15px] text-ink-2">{subtitle}</p>
          )}
        </header>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
