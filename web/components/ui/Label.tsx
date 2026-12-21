import type { ElementType, HTMLAttributes } from "react";

export interface LabelProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  htmlFor?: string;
}

/** Section label: 11px uppercase, 0.08em tracking. */
export function Label({ as: Tag = "span", className = "", ...rest }: LabelProps) {
  return <Tag className={`label ${className}`} {...rest} />;
}
