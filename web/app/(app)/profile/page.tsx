"use client";

import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { ProfileCards } from "@/components/profile/ProfileCards";

export default function ProfilePage() {
  return (
    <Page
      title="Your profile"
      subtitle="Genie checks every dish against these. Open a card to change it."
      back={{ href: "/", label: "Back to Genie" }}
    >
      <ProfileCards />
      <p className="mt-8 text-[13px] text-ink-2">
        <Link href="/credits" className="underline hover:text-ink">
          Photo credits
        </Link>
      </p>
    </Page>
  );
}
