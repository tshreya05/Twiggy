"use client";

import { useRouter } from "next/navigation";
import { Page } from "@/components/layout/Page";
import { ProfileForm } from "@/components/profile/ProfileForm";

export default function OnboardingPage() {
  const router = useRouter();
  return (
    <Page
      title="Before we start"
      subtitle="Tell Genie what you eat and where to deliver."
    >
      <ProfileForm
        submitLabel="Save and continue"
        onSaved={() => router.push("/")}
      />
    </Page>
  );
}
