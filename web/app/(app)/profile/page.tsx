"use client";

import { Page } from "@/components/layout/Page";
import { ProfileForm } from "@/components/profile/ProfileForm";

export default function ProfilePage() {
  return (
    <Page
      title="Your profile"
      subtitle="Genie checks every dish against these."
      back={{ href: "/", label: "Back to Genie" }}
    >
      <ProfileForm savedMessage="Saved." />
    </Page>
  );
}
