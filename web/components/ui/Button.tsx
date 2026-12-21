import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "ghost";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const base =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-4 text-[15px] font-medium disabled:cursor-not-allowed";
const variants: Record<ButtonVariant, string> = {
  primary: "bg-chili text-paper hover:bg-ink disabled:bg-rule disabled:text-ink-2",
  ghost: "border border-rule bg-transparent text-ink hover:border-ink disabled:text-ink-3 disabled:hover:border-rule",
};

export function Button({ variant = "primary", className = "", type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}
