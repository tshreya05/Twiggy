"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { profileSummary } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";

/** Always says who the order is for and where it goes; tinted when it isn't for the account holder. Changing that
 *  is done by changing the delivery address on the profile page. */
export function TopBar() {
  const { profile, signOut } = useGenie();
  const path = usePathname() ?? "/";
  // The current section reads in ink; the others stay muted.
  const tone = (active: boolean) => (active ? "text-ink" : "text-ink-2 hover:text-ink");
  const onBrowse = path.startsWith("/browse");
  const onOrders = path.startsWith("/orders");
  const onProfile = path.startsWith("/profile");
  return (
    <header
      className={`flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 border-b border-rule px-4 sm:flex-nowrap md:px-6 ${
        profile?.ordering_for ? "bg-saffron-tint" : ""
      }`}
    >
      <Link href="/" aria-label="twiggy home" className="shrink-0 text-[22px] leading-none">
        <Wordmark />
      </Link>
      {/* Its own line on phones, where the links fill the first one. */}
      {profile && !path.startsWith("/onboarding") && (
        <p
          aria-live="polite"
          className="order-last w-full truncate pb-2 text-[13px] text-ink sm:order-none sm:w-auto sm:max-w-[45%] sm:shrink-0 sm:pb-0"
        >
          Ordering for <strong className="font-medium">{profile.ordering_for ?? "me"}</strong> · {profile.city}
        </p>
      )}
      <nav aria-label="Main" className="ml-auto flex h-12 min-w-0 items-center gap-4">
        <Link href="/browse" aria-current={onBrowse ? "page" : undefined} className={`shrink-0 text-[13px] ${tone(onBrowse)}`}>
          Browse
        </Link>
        <Link href="/orders" aria-current={onOrders ? "page" : undefined} className={`shrink-0 text-[13px] ${tone(onOrders)}`}>
          Orders
        </Link>
        {profile ? (
          <Link href="/profile" aria-current={onProfile ? "page" : undefined} className={`truncate text-[13px] ${tone(onProfile)}`}>
            <span className="sm:hidden">Profile</span>
            <span className="hidden sm:inline">{profileSummary(profile, false)}</span>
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
