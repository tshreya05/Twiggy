import type { ButtonHTMLAttributes } from "react";

export function TextButton({ className = "", type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center px-2 text-[15px] text-chili hover:underline disabled:cursor-not-allowed disabled:text-ink-3 disabled:no-underline ${className}`}
      {...rest}
    />
  );
}
