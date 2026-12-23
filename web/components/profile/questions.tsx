"use client";

import { useId } from "react";
import type { Diet } from "@/lib/api/types";
import { formatINR } from "@/lib/format";
import { validateBudget } from "@/lib/validate";
import type { ProfileDraft } from "./useProfileDraft";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;

const DIETS: { value: Diet; label: string; hint: string }[] = [
  { value: "veg", label: "Vegetarian", hint: "No meat, fish or egg" },
  { value: "eggetarian", label: "Eggetarian", hint: "Vegetarian, plus eggs" },
  { value: "jain", label: "Jain", hint: "No onion, garlic or root vegetables" },
  { value: "nonveg", label: "Non-vegetarian", hint: "Meat, fish and egg are fine" },
];

// The dataset's allergen names, plus fish, which the server reads from dish names. "tree_nut" is shown as "tree nut".
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "egg", "soy", "shellfish", "fish"] as const;
const BUDGET_PICKS = [300, 500, 1000];

const pretty = (allergen: string) => allergen.replace("_", " ");

export interface FieldProps {
  draft: ProfileDraft;
  change: (patch: Partial<ProfileDraft>) => void;
  error: string | null;
}

const option = (on: boolean) =>
  `rounded-sm border text-ink ${
    on ? "border-ink bg-paper-2 shadow-[inset_0_0_0_1px_var(--ink)]" : "border-rule bg-transparent hover:border-ink"
  }`;
const focusRing =
  "cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-chili";

function NameField({ draft, change }: FieldProps) {
  return (
    <input
      aria-label="Their name"
      type="text"
      autoComplete="off"
      maxLength={60}
      value={draft.name ?? ""}
      placeholder="Mum"
      onChange={(e) => change({ name: e.target.value })}
      className="w-full border-b border-ink bg-transparent pb-1 font-display text-[32px] leading-tight text-ink placeholder:text-ink-3 focus:outline-none"
    />
  );
}

function CityField({ draft, change }: FieldProps) {
  const uid = useId();
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="City" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CITIES.map((c) => (
          <label key={c} className={`${option(draft.city === c)} ${focusRing} flex min-h-12 items-center px-4`}>
            <input
              type="radio"
              name={`${uid}-city`}
              value={c}
              checked={draft.city === c}
              onChange={() => change({ city: c })}
              className="sr-only"
            />
            {c}
          </label>
        ))}
      </div>
      <div>
        <label htmlFor={`${uid}-address`} className="label mb-2 block">
          {draft.name === undefined ? "Delivery address (optional)" : "Their delivery address"}
        </label>
        <textarea
          id={`${uid}-address`}
          rows={2}
          value={draft.address}
          placeholder="Flat, street, area"
          onChange={(e) => change({ address: e.target.value })}
          className="w-full resize-none rounded-sm border border-rule bg-paper px-3 py-2 text-[15px] text-ink placeholder:text-ink-3"
        />
      </div>
    </div>
  );
}

function DietField({ draft, change }: FieldProps) {
  const uid = useId();
  return (
    <div role="radiogroup" aria-label="Diet" className="grid gap-2 sm:grid-cols-2">
      {DIETS.map((d) => (
        <label
          key={d.value}
          className={`${option(draft.diet === d.value)} ${focusRing} flex min-h-16 flex-col justify-center px-4 py-3 sm:min-h-24`}
        >
          <input
            type="radio"
            name={`${uid}-diet`}
            value={d.value}
            checked={draft.diet === d.value}
            onChange={() => change({ diet: d.value })}
            className="sr-only"
          />
          <span className="text-[17px] font-medium">{d.label}</span>
          <span className="text-[13px] text-ink-2">{d.hint}</span>
        </label>
      ))}
    </div>
  );
}

function AllergenField({ draft, change }: FieldProps) {
  const chosen = draft.allergens ?? [];
  const none = draft.allergens?.length === 0;
  const chip = "min-h-12 px-4 text-left text-[15px] first-letter:uppercase";
  return (
    <div role="group" aria-label="Allergens" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {ALLERGENS.map((a) => {
        const on = chosen.includes(a);
        return (
          <button
            key={a}
            type="button"
            aria-pressed={on}
            onClick={() => change({ allergens: on ? chosen.filter((x) => x !== a) : [...chosen, a] })}
            className={`${option(on)} ${chip}`}
          >
            {pretty(a)}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={none}
        onClick={() => change({ allergens: [] })}
        className={`${option(none)} ${chip} col-span-full`}
      >
        No allergies
      </button>
    </div>
  );
}

function BudgetField({ draft, change, error }: FieldProps) {
  const uid = useId();
  return (
    <div className="space-y-5">
      <div className="flex items-baseline gap-2 border-b border-ink pb-1 font-display text-[40px] leading-tight text-ink">
        <span aria-hidden="true" className="text-ink-2">
          ₹
        </span>
        <input
          aria-label="Budget in rupees"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={draft.budget}
          onChange={(e) => change({ budget: e.target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${uid}-error` : undefined}
          className="w-full min-w-0 bg-transparent tabular-nums focus:outline-none"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {BUDGET_PICKS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={draft.budget.trim() === String(n)}
            onClick={() => change({ budget: String(n) })}
            className={`${option(draft.budget.trim() === String(n))} min-h-12 text-[15px] tabular-nums`}
          >
            {formatINR(n)}
          </button>
        ))}
      </div>
      {error && (
        <p id={`${uid}-error`} role="alert" className="text-[13px] text-chili">
          {error}
        </p>
      )}
    </div>
  );
}

export interface Question {
  id: "name" | "city" | "diet" | "allergens" | "budget";
  label: string;
  question: string;
  hint: string;
  /** The wording when it is about someone else. */
  theirs?: { question?: string; hint?: string };
  Field: (props: FieldProps) => React.ReactNode;
  /** The answer in words, for the review card and the profile page. */
  answer: (d: ProfileDraft) => string;
  /** null when the answer is usable. */
  problem: (d: ProfileDraft) => string | null;
}

/** Asked first when ordering for someone else. */
export const NAME_QUESTION: Question = {
  id: "name",
  label: "Name",
  question: "Who are you ordering for?",
  hint: "A name you'll recognise. It shows on their orders.",
  Field: NameField,
  answer: (d) => d.name?.trim() ?? "",
  problem: (d) => (d.name?.trim() ? null : "Add their name to continue."),
};

/** One card each, in the order they are asked. */
export const QUESTIONS: Question[] = [
  {
    id: "city",
    label: "Delivery",
    question: "Where should we deliver?",
    hint: "Genie only shows restaurants in your city.",
    theirs: { hint: "Genie only shows restaurants in their city." },
    Field: CityField,
    answer: (d) => [d.address.trim(), d.city].filter(Boolean).join(", "),
    problem: (d) => {
      if (!d.city) return d.name === undefined ? "Pick your city to continue." : "Pick their city to continue.";
      return d.name === undefined || d.address.trim() ? null : "Add their address, so the food reaches them.";
    },
  },
  {
    id: "diet",
    label: "Diet",
    question: "How do you eat?",
    hint: "Dishes that don't fit are never added to your cart.",
    theirs: { question: "How do they eat?" },
    Field: DietField,
    answer: (d) => DIETS.find((x) => x.value === d.diet)?.label ?? "",
    problem: (d) => (d.diet ? null : "Pick one to continue."),
  },
  {
    id: "allergens",
    label: "Allergies",
    question: "Anything you can't eat?",
    hint: "Pick all that apply. Genie blocks every dish that contains them.",
    theirs: {
      question: "Anything they can't eat?",
      hint: "Check with them if you're not sure. Genie blocks every dish that contains what you pick.",
    },
    Field: AllergenField,
    answer: (d) => (d.allergens?.length ? `No ${d.allergens.map(pretty).join(", ")}` : "No allergies"),
    problem: (d) => (d.allergens ? null : "Pick any that apply, or \"No allergies\"."),
  },
  {
    id: "budget",
    label: "Budget",
    question: "What's your usual budget?",
    hint: "Per order. Genie checks with you before going over it.",
    theirs: { question: "What's the budget for their orders?" },
    Field: BudgetField,
    answer: (d) => `${formatINR(Number(d.budget))} an order`,
    problem: (d) => validateBudget(d.budget),
  },
];
