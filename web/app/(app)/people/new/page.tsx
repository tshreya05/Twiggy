"use client";

import { useRouter } from "next/navigation";
import { Page } from "@/components/layout/Page";
import { ProfileDeck } from "@/components/profile/ProfileDeck";

export default function NewPersonPage() {
  const router = useRouter();
  return (
    <Page
      title="Ordering for someone else"
      subtitle="They get their own profile, so Genie checks every dish against what they can eat. Yours stays as it is."
      back={{ href: "/", label: "Back to Genie" }}
    >
      <ProfileDeck forSomeoneElse onDone={() => router.push("/")} />
    </Page>
  );
}
