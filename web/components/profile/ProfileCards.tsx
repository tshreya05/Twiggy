"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { PersonSummary } from "@/lib/api/types";
import { cartCount } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";
import { keepNewPerson } from "@/lib/state/newPerson";
import { QUESTIONS, type Question } from "./questions";
import { draftFrom, useProfile, type ProfileDraft } from "./useProfileDraft";

/** The saved answers, one card each. Opening a card turns it over to change that answer. A new city or address asks
 *  who it is for, which is the one place to start ordering for someone else or to go back. */
export function ProfileCards() {
  const { loaded, loadError, saving, saveError, save, clearSaveError } = useProfile();
  const [open, setOpen] = useState<Question["id"] | null>(null);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<Question["id"] | null>(null);
  const [asking, setAsking] = useState(false); // a new city or address: moved, or someone else's?
  const [others, setOthers] = useState<PersonSummary[]>([]); // saved people this could be for
  const [switching, setSwitching] = useState(false);
  const { cart, switchPerson } = useGenie();
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const fronts = useRef(new Map<string, HTMLButtonElement>());
  const closed = useRef<string | null>(null);

  // Focus follows the card: onto the question when it opens, back to its front when it closes.
  useEffect(() => {
    if (open) heading.current?.focus();
    else if (closed.current) fronts.current.get(closed.current)?.focus();
  }, [open]);

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!loaded) return <Skeleton lines={8} />;
  const profile = loaded;

  function close() {
    closed.current = open;
    setOpen(null);
    setError(null);
    setAsking(false);
    clearSaveError();
  }

  async function onSubmit(e: FormEvent, q: Question) {
    e.preventDefault();
    if (!draft || saving) return;
    const problem = q.problem(draft);
    if (problem) return setError(problem);
    const was = draftFrom(profile);
    // Adding a first address is not a move; a different city or a different address may be someone else's.
    const elsewhere = draft.city !== was.city || (was.address !== "" && draft.address.trim() !== was.address.trim());
    if (q.id === "city" && elsewhere) {
      const people = await getApi().listPeople().catch(() => []); // without the list, they can still move or add someone
      setOthers(people.filter((p) => !p.is_active));
      return setAsking(true);
    }
    await store(q.id);
  }

  async function store(id: Question["id"]) {
    if (draft && (await save(draft))) {
      setSavedId(id);
      close();
    }
  }

  function someoneElse() {
    if (draft) keepNewPerson({ city: draft.city, address: draft.address === draftFrom(profile).address ? "" : draft.address });
    router.push("/people/new");
  }

  async function switchTo(p: PersonSummary) {
    setSwitching(true);
    setError(null);
    try {
      await switchPerson(p.person_id);
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : MESSAGES.generic);
      setSwitching(false);
    }
  }

  const items = cartCount(cart.view);
  const busy = saving || switching;

  return (
    <div className="grid grid-flow-row-dense gap-4 sm:grid-cols-2">
      {QUESTIONS.map((q) =>
        open === q.id && draft ? (
          <form
            key={q.id}
            noValidate
            onSubmit={(e) => onSubmit(e, q)}
            className="deck-card deck-turn col-span-full"
            aria-label={q.label}
          >
            <p className="label">{q.label}</p>
            <h2 ref={heading} tabIndex={-1} className="mt-2 font-display text-[24px] leading-tight text-ink outline-none">
              {q.question}
            </h2>
            <p className="mb-6 mt-1 text-[15px] text-ink-2">{q.hint}</p>
            <q.Field
              draft={draft}
              error={error}
              change={(patch) => {
                setAsking(false);
                setDraft({ ...draft, ...patch });
                setError(null);
              }}
            />
            {saveError && (
              <Notice tone="error" className="mt-4">
                {saveError}
              </Notice>
            )}
            {asking ? (
              <div role="alert" className="mt-6 border-l-[3px] border-saffron bg-saffron-tint px-4 py-3">
                <p className="text-[15px] text-ink">
                  {profile.ordering_for
                    ? `Has ${profile.ordering_for} moved, or are you ordering for someone else?`
                    : "Have you moved, or are you ordering for someone else?"}
                </p>
                {items > 0 && (
                  <p className="mt-1 text-[13px] text-ink-2">
                    Ordering for someone else empties your cart ({items} {items === 1 ? "item" : "items"}).
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={() => store(q.id)} disabled={busy}>
                    {saving ? "Saving" : profile.ordering_for ? `${profile.ordering_for} has moved` : "I've moved"}
                  </Button>
                  {others.map((p) => (
                    <Button key={p.person_id} variant="ghost" onClick={() => switchTo(p)} disabled={busy}>
                      {p.person_id === "me" ? "It's for me" : `It's for ${p.name}`} · {p.city}
                    </Button>
                  ))}
                  <Button variant="ghost" onClick={someoneElse} disabled={busy}>
                    {others.length > 0 ? "Someone new" : "Someone else"}
                  </Button>
                </div>
                {others.length > 0 && (
                  <p className="mt-2 text-[13px] text-ink-2">Saved people keep their own saved address.</p>
                )}
                {error && <p className="mt-2 text-[13px] text-chili">{error}</p>}
              </div>
            ) : (
              <div className="mt-6 flex justify-end gap-3">
                <Button variant="ghost" onClick={close} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="min-w-24">
                  {saving ? "Saving" : "Save"}
                </Button>
              </div>
            )}
          </form>
        ) : (
          <button
            key={q.id}
            type="button"
            disabled={saving}
            ref={(el) => {
              if (el) fronts.current.set(q.id, el);
              else fronts.current.delete(q.id);
            }}
            onClick={() => {
              setDraft(draftFrom(profile));
              setError(null);
              clearSaveError();
              setSavedId(null);
              setOpen(q.id);
            }}
            className="deck-front"
          >
            <span className="flex items-baseline justify-between gap-4">
              <span className="label">{q.label}</span>
              <span className="text-[13px] text-chili">{savedId === q.id ? "Saved" : "Change"}</span>
            </span>
            <span className="mt-auto break-words font-display text-[22px] leading-snug">{q.answer(draftFrom(profile))}</span>
          </button>
        ),
      )}
      <p role="status" className="sr-only">
        {savedId ? "Saved." : ""}
      </p>
    </div>
  );
}
