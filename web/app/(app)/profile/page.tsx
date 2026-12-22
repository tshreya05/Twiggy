"use client";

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
    </Page>
  );
}
