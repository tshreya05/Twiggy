"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { cartCount } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";
import { keepNewPerson, newPersonDetails } from "@/lib/state/newPerson";
import { NAME_QUESTION, QUESTIONS } from "./questions";
import { EMPTY_PERSON, draftFrom, useProfile, type ProfileDraft } from "./useProfileDraft";

const FOR_THEM = [NAME_QUESTION, ...QUESTIONS.map((q) => ({ ...q, ...q.theirs }))];

/** First-time setup as a deck of cards: one question each, then a card to check the answers. The same deck adds
 *  someone else to order for; nothing about them is filled in from the user's own answers. */
export function ProfileDeck({ onDone, forSomeoneElse = false }: { onDone: () => void; forSomeoneElse?: boolean }) {
  const { cart } = useGenie();
  const questions = forSomeoneElse ? FOR_THEM : QUESTIONS;
  const [start] = useState<ProfileDraft>(() => ({ ...EMPTY_PERSON, ...(forSomeoneElse ? newPersonDetails() : null) }));
  useEffect(() => () => keepNewPerson(null), []);
  const { loaded, loadError, saving, saveError, save } = useProfile();
  const [edits, setEdits] = useState<Partial<ProfileDraft>>({});
  const [step, setStep] = useState(0);
  const [back, setBack] = useState(false);
  const [reviewing, setReviewing] = useState(false); // came back from the review card to change one answer
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Each new card takes focus, so keyboard and screen-reader users land on its question.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!loaded) return <Skeleton lines={8} />;

  // A new account carries default answers. City and diet must be the user's own choice, so they start empty.
  const draft: ProfileDraft = { ...(forSomeoneElse ? start : { ...draftFrom(loaded), city: null, diet: null }), ...edits };
  const last = questions.length;
  const q = questions[step];
  const them = draft.name?.trim();

  function go(to: number) {
    moved.current = true;
    setBack(to < step);
    setError(null);
    setStep(to);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (q) {
      const problem = q.problem(draft);
      if (problem) return setError(problem);
      go(reviewing ? last : step + 1);
      setReviewing(false);
    } else if (await save(draft)) {
      onDone();
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="mb-4 flex items-center gap-4">
        <div aria-hidden="true" className="flex flex-1 gap-1.5">
          {[...questions, null].map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-sm ${i <= step ? "bg-ink" : "bg-rule"}`} />
          ))}
        </div>
        <p className="text-[13px] tabular-nums text-ink-2">
          <span className="sr-only">Card </span>
          {step + 1} of {last + 1}
        </p>
      </div>

      <div className="deck" data-left={Math.min(2, last - step)}>
        <section key={step} className={`deck-card ${back ? "deck-back" : "deck-next"}`}>
          <p className="label">{q ? q.label : "All set"}</p>
          <h2 ref={heading} tabIndex={-1} className="mt-2 font-display text-[28px] leading-tight text-ink outline-none">
            {q ? q.question : "Does this look right?"}
          </h2>
          <p className="mt-1 text-[15px] text-ink-2">
            {q
              ? q.hint
              : forSomeoneElse
                ? `Saving starts ordering for ${them}${cartCount(cart.view) > 0 ? " and empties your cart" : ""}. To switch back, change the delivery address in the profile.`
                : "You can change these any time from your profile."}
          </p>

          <div className="mt-6 flex-1">
            {q ? (
              <q.Field
                draft={draft}
                error={error}
                change={(patch) => {
                  setEdits((cur) => ({ ...cur, ...patch }));
                  setError(null);
                }}
              />
            ) : (
              <dl className="divide-y divide-rule border-y border-rule">
                {questions.map((x, i) => (
                  <div key={x.id} className="flex items-baseline gap-4 py-3">
                    <dt className="label w-20 shrink-0">{x.label}</dt>
                    <dd className="min-w-0 flex-1 break-words text-ink">{x.answer(draft)}</dd>
                    <dd>
                      <button
                        type="button"
                        aria-label={`Change ${x.label.toLowerCase()}`}
                        onClick={() => {
                          setReviewing(true);
                          go(i);
                        }}
                        className="text-[13px] text-chili underline underline-offset-2"
                      >
                        Change
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {error && q?.id !== "budget" && (
            <p role="alert" className="mt-4 text-[13px] text-chili">
              {error}
            </p>
          )}
          {saveError && !q && (
            <Notice tone="error" className="mt-4">
              {saveError}
            </Notice>
          )}

          <div className="mt-6 flex items-center justify-between gap-4">
            {step > 0 && !reviewing ? (
              <Button variant="ghost" onClick={() => go(step - 1)} disabled={saving}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={saving} className="min-w-32">
              {q ? (reviewing ? "Done" : "Next") : saving ? "Saving" : them ? `Order for ${them}` : "Start ordering"}
            </Button>
          </div>
        </section>
      </div>
    </form>
  );
}
