import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

export interface NoticeProps {
  tone?: "info" | "error";
  children: ReactNode;
  className?: string;
}

/** Plain inline message. Errors use chilli text and an icon, never an emoji or symbol character. */
export function Notice({ tone = "info", children, className = "" }: NoticeProps) {
  const error = tone === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`flex items-start gap-2 text-[13px] ${error ? "text-chili" : "text-ink-2"} ${className}`}
    >
      <Icon icon={error ? CircleAlert : Info} size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
