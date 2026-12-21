"use client";

import { useRouter } from "next/navigation";
import { ProfileForm } from "@/components/profile/ProfileForm";

export default function OnboardingPage() {
  const router = useRouter();
  return (
    <main className="quiet-scroll h-full overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-xl">
        <h1 className="font-display text-[28px] leading-tight text-ink">Before we start</h1>
        <p className="mb-8 mt-1 text-[15px] text-ink-2">Tell Genie what you eat and where to deliver.</p>
        <ProfileForm submitLabel="Save and continue" onSaved={() => router.push("/")} />
      </div>
    </main>
  );
}
