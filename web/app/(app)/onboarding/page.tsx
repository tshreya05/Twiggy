"use client";

import { useRouter } from "next/navigation";
import { Page } from "@/components/layout/Page";
import { ProfileDeck } from "@/components/profile/ProfileDeck";

export default function OnboardingPage() {
  const router = useRouter();
  return (
    <Page
      title="Before we start"
      subtitle="Four quick questions, so every suggestion suits you."
    >
      <ProfileDeck onDone={() => router.push("/")} />
    </Page>
  );
}
