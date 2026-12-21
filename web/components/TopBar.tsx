"use client";

import Link from "next/link";
import { Wordmark } from "@/components/brand/Wordmark";
import { profileSummary } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";

export function TopBar() {
  const { profile, signOut } = useGenie();
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-rule px-4 md:px-6">
      <Link href="/" aria-label="twiggy home" className="text-[22px] leading-none">
        <Wordmark />
      </Link>
      <nav aria-label="Main" className="flex min-w-0 items-center gap-4">
        <Link href="/orders" className="shrink-0 text-[13px] text-ink-2 hover:text-ink">
          Orders
        </Link>
        {profile ? (
          <Link href="/profile" className="truncate text-[13px] text-ink-2 hover:text-ink">
            {profileSummary(profile)}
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
