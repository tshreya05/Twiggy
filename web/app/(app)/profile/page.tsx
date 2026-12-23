"use client";

import Link from "next/link";
import { useState } from "react";
import { Page } from "@/components/layout/Page";
import { ProfileCards } from "@/components/profile/ProfileCards";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import { useGenie } from "@/lib/state/GenieProvider";

/** Forgets the details of the person being ordered for, after asking once. */
function RemovePerson({ id, name }: { id: string; name: string }) {
  const { removePerson } = useGenie();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await removePerson(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : MESSAGES.generic);
      setBusy(false);
    }
  }

  if (!asking) {
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        Remove {name}
      </Button>
    );
  }
  return (
    <div>
      <p className="text-[15px] text-ink">
        Remove {name}&apos;s details and empty the cart? Past orders stay in your list.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={remove}>
          Remove {name}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => setAsking(false)}>
          Keep
        </Button>
      </div>
      {error && (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const { profile } = useGenie();
  const name = profile?.ordering_for;
  return (
    <Page
      title={name ? `${name}'s profile` : "Your profile"}
      subtitle="Genie checks every dish against these. Open a card to change it."
      back={{ href: "/", label: "Back to Genie" }}
    >
      <ProfileCards key={profile?.person_id ?? "me"} />
      {name && profile.person_id && (
        <div className="mt-8" key={profile.person_id}>
          <RemovePerson id={profile.person_id} name={name} />
        </div>
      )}
      <p className="mt-8 text-[13px] text-ink-2">
        <Link href="/credits" className="underline hover:text-ink">
          Photo credits
        </Link>
      </p>
    </Page>
  );
}
