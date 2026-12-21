"use client";

import Link from "next/link";
import { ProfileForm } from "@/components/profile/ProfileForm";

export default function ProfilePage() {
  return (
    <main className="quiet-scroll h-full overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="text-[13px] text-ink-2 underline">
          Back to Genie
        </Link>
        <h1 className="mb-8 mt-6 font-display text-[28px] leading-tight text-ink">Your profile</h1>
        <ProfileForm savedMessage="Saved." />
      </div>
    </main>
  );
}
