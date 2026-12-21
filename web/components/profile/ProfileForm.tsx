"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { Diet, Profile } from "@/lib/api/types";
import { useGenie } from "@/lib/state/GenieProvider";
import { validateBudget } from "@/lib/validate";

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;

export const DIETS: { value: Diet; label: string; hint: string }[] = [
  { value: "veg", label: "Vegetarian", hint: "No meat, fish or egg." },
  { value: "eggetarian", label: "Eggetarian", hint: "Vegetarian food, plus eggs." },
  { value: "jain", label: "Jain", hint: "Vegetarian, with no onion, garlic or root vegetables." },
  { value: "nonveg", label: "Non-vegetarian", hint: "Meat, fish and egg are all fine." },
];

// The dataset's allergen names. "tree_nut" is shown as "tree nut".
export const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "egg", "soy", "shellfish"] as const;

const BUDGET_PICKS = [300, 500, 1000];

const optionBase =
  "cursor-pointer rounded-sm border bg-transparent text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-chili";

export interface ProfileFormProps {
  /** Called after a successful save. */
  onSaved?: (profile: Profile) => void;
  /** Shown beside the save button after a successful save. */
  savedMessage?: string;
  submitLabel?: string;
}

export function ProfileForm({ onSaved, savedMessage, submitLabel = "Save" }: ProfileFormProps) {
  const { setProfile } = useGenie();
  const uid = useId();
  const [loaded, setLoaded] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [city, setCity] = useState<string>("Pune");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    getApi()
      .getMe()
      .then((p) => {
        if (!alive) return;
        setLoaded(p);
        setCity(p.city);
        setAddress(p.address ?? "");
        setDiet(p.diet);
        setAllergens(p.allergens);
        setBudget(String(p.default_budget_inr));
      })
      .catch((err: unknown) => {
        if (!alive || (err instanceof ApiError && err.kind === "unauthorized")) return;
        setLoadError(err instanceof ApiError ? err.message : MESSAGES.generic);
      });
    return () => {
      alive = false;
    };
  }, []);

  function touch() {
    setSaved(false);
    setSaveError(null);
  }

  function toggleAllergen(a: string) {
    touch();
    setAllergens((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]));
  }

  function pickBudget(n: number) {
    touch();
    setBudget(String(n));
    setBudgetError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = validateBudget(budget);
    setBudgetError(problem);
    if (problem) return;
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    const next: Profile = {
      name: loaded?.name ?? null,
      email: loaded?.email ?? null,
      city,
      address: address.trim() === "" ? null : address.trim(),
      diet,
      allergens,
      default_budget_inr: Number(budget.trim()),
    };
    try {
      const result = await getApi().updateMe(next);
      setLoaded(result);
      setProfile(result);
      setSaved(true);
      onSaved?.(result);
    } catch (err) {
      if (err instanceof ApiError && err.kind === "unauthorized") return;
      setSaveError(err instanceof ApiError ? err.message : MESSAGES.generic);
    } finally {
      setSaving(false);
    }
  }

  if (!loaded && !loadError) return <Skeleton lines={8} />;
  if (!loaded && loadError) return <Notice tone="error">{loadError}</Notice>;

  const budgetId = `${uid}-budget`;
  const budgetMsgId = `${uid}-budget-msg`;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <fieldset>
        <legend className="label mb-2">CITY</legend>
        <div role="radiogroup" aria-label="City" className="flex flex-wrap gap-2">
          {CITIES.map((c) => (
            <label
              key={c}
              className={`${optionBase} flex min-h-10 items-center px-4 text-[15px] ${
                city === c ? "border-2 border-ink" : "border-rule hover:border-ink"
              }`}
            >
              <input
                type="radio"
                name={`${uid}-city`}
                value={c}
                checked={city === c}
                onChange={() => {
                  touch();
                  setCity(c);
                }}
                className="sr-only"
              />
              {c}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <Label as="label" htmlFor={`${uid}-address`} className="mb-2 block">
          DELIVERY ADDRESS
        </Label>
        <textarea
          id={`${uid}-address`}
          rows={3}
          value={address}
          onChange={(e) => {
            touch();
            setAddress(e.target.value);
          }}
          className="w-full rounded-sm border border-rule bg-paper px-3 py-2 text-[15px] text-ink"
        />
      </div>

      <fieldset>
        <legend className="label mb-2">DIET</legend>
        <div role="radiogroup" aria-label="Diet" className="space-y-2">
          {DIETS.map((d) => (
            <label
              key={d.value}
              className={`${optionBase} flex min-h-14 flex-col justify-center px-4 py-2 ${
                diet === d.value ? "border-2 border-ink" : "border-rule hover:border-ink"
              }`}
            >
              <input
                type="radio"
                name={`${uid}-diet`}
                value={d.value}
                checked={diet === d.value}
                onChange={() => {
                  touch();
                  setDiet(d.value);
                }}
                className="sr-only"
              />
              <span className="text-[17px] font-medium">{d.label}</span>
              <span className="text-[13px] text-ink-2">{d.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label mb-2">ALLERGENS</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => {
            const on = allergens.includes(a);
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => toggleAllergen(a)}
                className={`min-h-10 rounded-sm border bg-transparent px-3 text-[15px] capitalize text-ink ${
                  on ? "border-2 border-ink" : "border-rule hover:border-ink"
                }`}
              >
                {a.replace("_", " ")}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div>
        <Label as="label" htmlFor={budgetId} className="mb-2 block">
          DEFAULT BUDGET
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-h-10 items-center rounded-sm border border-rule bg-paper px-3 focus-within:border-ink">
            <span aria-hidden="true" className="mr-1 text-ink-2">
              ₹
            </span>
            <input
              id={budgetId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={budget}
              onChange={(e) => {
                touch();
                setBudget(e.target.value);
                setBudgetError(null);
              }}
              aria-invalid={budgetError ? true : undefined}
              aria-describedby={budgetError ? budgetMsgId : undefined}
              className="w-24 bg-transparent py-2 text-[15px] tabular-nums text-ink"
            />
          </div>
          {BUDGET_PICKS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => pickBudget(n)}
              className="min-h-10 rounded-sm border border-rule px-3 text-[15px] tabular-nums text-ink hover:border-ink"
            >
              {`₹${n.toLocaleString("en-IN")}`}
            </button>
          ))}
        </div>
        {budgetError && (
          <p id={budgetMsgId} role="alert" className="mt-2 text-[13px] text-chili">
            {budgetError}
          </p>
        )}
      </div>

      <p className="text-[15px] text-ink-2">
        Genie will never add a dish that breaks these, and will always ask before placing an order.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving" : submitLabel}
        </Button>
        {saved && savedMessage && (
          <p role="status" className="text-[15px] text-ink">
            {savedMessage}
          </p>
        )}
      </div>
      {saveError && <Notice tone="error">{saveError}</Notice>}
    </form>
  );
}
