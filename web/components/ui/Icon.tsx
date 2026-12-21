import type { LucideIcon, LucideProps } from "lucide-react";

export interface IconProps extends Omit<LucideProps, "ref" | "strokeWidth"> {
  icon: LucideIcon;
}

/** The only way icons are rendered: lucide with a fixed 1.5px stroke. */
export function Icon({ icon: Glyph, size = 16, "aria-hidden": ariaHidden = true, ...rest }: IconProps) {
  return <Glyph size={size} strokeWidth={1.5} aria-hidden={ariaHidden} {...rest} />;
}
