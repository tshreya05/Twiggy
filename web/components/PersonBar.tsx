"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { PersonSummary } from "@/lib/api/types";
import { cartCount } from "@/lib/profileSummary";
import { useGenie } from "@/lib/state/GenieProvider";

/** Always says who the order is for, and switches to someone else. Tinted when it isn't the account holder. */
export function PersonBar() {
  const { profile, cart, switchPerson } = useGenie();
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<PersonSummary[] | null>(null);
  const [asking, setAsking] = useState<PersonSummary | null>(null); // the cart would be emptied: sure?
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  const explain = (err: unknown) => setError(err instanceof ApiError ? err.message : MESSAGES.generic);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setPeople(null); // who is active may have changed since it was last open
    setAsking(null);
    setError(null);
    getApi()
      .listPeople()
      .then((p) => alive && setPeople(p))
      .catch((err: unknown) => alive && explain(err));
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      alive = false;
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useEffect(() => setOpen(false), [path]);

  if (!profile || path.startsWith("/onboarding")) return null;
  const items = cartCount(cart.view);

  async function choose(p: PersonSummary) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await switchPerson(p.person_id);
      setOpen(false);
      toggle.current?.focus();
    } catch (err) {
      explain(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      ref={box}
      className={`relative z-20 shrink-0 border-b border-rule px-4 md:px-6 ${profile.ordering_for ? "bg-saffron-tint" : ""}`}
    >
      <div className="flex min-h-10 items-center justify-between gap-4 text-[13px]">
        <p className="min-w-0 truncate text-ink" aria-live="polite">
          Ordering for <strong className="font-medium">{profile.ordering_for ?? "me"}</strong> · {profile.city}
        </p>
        <button
          ref={toggle}
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-10 shrink-0 text-ink underline underline-offset-2 hover:text-chili"
        >
          {open ? "Close" : "Change person"}
        </button>
      </div>
      {open && (
        <div className="absolute right-4 top-full w-[min(20rem,calc(100vw-2rem))] rounded-b-sm border border-t-0 border-rule bg-paper p-4 md:right-6">
          {asking ? (
            <>
              <p className="text-[15px] text-ink">
                Switching to {asking.person_id === "me" ? "your own profile" : asking.name} empties your cart (
                {items} {items === 1 ? "item" : "items"}).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => choose(asking)}>
                  Empty cart and switch
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setAsking(null)}>
                  Keep cart
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="label">Who is this order for?</p>
              {!people && !error && <p className="mt-2 text-[13px] text-ink-2">Loading</p>}
              <ul className="mt-2 max-h-60 divide-y divide-rule overflow-y-auto border-y border-rule">
                {people?.map((p) => (
                  <li key={p.person_id}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-current={p.is_active ? "true" : undefined}
                      onClick={() => (p.is_active ? setOpen(false) : items > 0 ? setAsking(p) : choose(p))}
                      className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] text-ink hover:text-chili"
                    >
                      <span className="min-w-0 truncate">
                        {p.name} <span className="text-ink-2">· {p.city}</span>
                      </span>
                      {p.is_active && <span className="shrink-0 text-[13px] text-ink-2">Now</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <Link
                href="/people/new"
                onClick={() => setOpen(false)}
                className="mt-2 inline-flex min-h-10 items-center text-[15px] text-chili underline underline-offset-2"
              >
                Someone else
              </Link>
            </>
          )}
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-chili">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
