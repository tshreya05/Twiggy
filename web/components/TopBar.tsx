"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { profileSummary } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";

export function TopBar() {
  const { profile, signOut } = useGenie();
  const path = usePathname() ?? "/";
  // The current section reads in ink; the others stay muted.
  const tone = (active: boolean) => (active ? "text-ink" : "text-ink-2 hover:text-ink");
  const onBrowse = path.startsWith("/browse");
  const onOrders = path.startsWith("/orders");
  const onProfile = path.startsWith("/profile");
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-6 border-b border-rule px-4 md:px-6">
      <Link href="/" aria-label="twiggy home" className="shrink-0 text-[22px] leading-none">
        <Wordmark />
      </Link>
      <nav aria-label="Main" className="flex min-w-0 items-center gap-4">
        <Link href="/browse" aria-current={onBrowse ? "page" : undefined} className={`shrink-0 text-[13px] ${tone(onBrowse)}`}>
          Browse
        </Link>
        <Link href="/orders" aria-current={onOrders ? "page" : undefined} className={`shrink-0 text-[13px] ${tone(onOrders)}`}>
          Orders
        </Link>
        {profile ? (
          <Link href="/profile" aria-current={onProfile ? "page" : undefined} className={`truncate text-[13px] ${tone(onProfile)}`}>
            <span className="sm:hidden">Profile</span>
            <span className="hidden sm:inline">{profileSummary(profile)}</span>
          </Link>
        ) : (
          <span className="h-3 w-40 rounded-sm bg-paper-2" aria-hidden="true" />
        )}
        <button type="button" onClick={signOut} className="shrink-0 text-[13px] text-ink-2 hover:text-ink">
          Sign out
        </button>
      </nav>
    </header>
  );
}
