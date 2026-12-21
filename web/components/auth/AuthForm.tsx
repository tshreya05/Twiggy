"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { getApi } from "@/lib/api";
import { tokenStore } from "@/lib/api/token";
import { validateAuth } from "@/lib/validate";

type Mode = "login" | "signup";
type Field = "name" | "email" | "password";

const inputClass =
  "min-h-12 w-full rounded-sm border border-rule bg-paper px-3.5 text-[16px] text-ink placeholder:text-ink-3 focus:border-ink focus:shadow-[0_0_0_1px_var(--ink)] focus:outline-none";

function TextField(props: {
  id: Field;
  label: string;
  type: string;
  value: string;
  autoComplete: string;
  error?: string;
  onChange: (v: string) => void;
}) {
  const errId = `${props.id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="label text-ink-2">
        {props.label}
      </label>
      <input
        id={props.id}
        name={props.id}
        type={props.type}
        value={props.value}
        autoComplete={props.autoComplete}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? errId : undefined}
        onChange={(e) => props.onChange(e.target.value)}
        className={inputClass}
      />
      {props.error && (
        <p id={errId} className="text-[13px] text-chili">
          {props.error}
        </p>
      )}
    </div>
  );
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const expired = useSearchParams().get("expired") === "1";
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const found = validateAuth({ name, email, password }, mode);
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const api = getApi();
      const { token } = signup
        ? await api.signup({ name: name.trim(), email: email.trim(), password })
        : await api.login({ email: email.trim(), password });
      tokenStore.set(token);
      router.replace(signup ? "/onboarding" : "/");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-7">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[36px] leading-tight text-ink">
          {signup ? "Pull up a chair." : "Welcome back."}
        </h1>
        <p className="text-[15px] text-ink-2">
          {signup
            ? "Create your account, tell Genie how you eat, and you're ready to order."
            : "Sign in and Genie will pick up where you left off."}
        </p>
      </div>
      {expired && !signup && <Notice>Your session ended. Please sign in again.</Notice>}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {signup && (
          <TextField id="name" label="Name" type="text" value={name} autoComplete="name" error={errors.name} onChange={setName} />
        )}
        <TextField id="email" label="Email" type="email" value={email} autoComplete="email" error={errors.email} onChange={setEmail} />
        <TextField
          id="password"
          label="Password"
          type="password"
          value={password}
          autoComplete={signup ? "new-password" : "current-password"}
          error={errors.password}
          onChange={setPassword}
        />
        {serverError && <Notice tone="error">{serverError}</Notice>}
        <Button type="submit" disabled={busy} className="mt-1 min-h-12 text-[15px]">
          {busy ? "One moment" : signup ? "Create account" : "Sign in"}
        </Button>
      </form>
      <p className="text-[15px] text-ink-2">
        {signup ? "Already have an account? " : "New to Twiggy? "}
        <Link href={signup ? "/login" : "/signup"} className="text-ink underline underline-offset-2">
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
