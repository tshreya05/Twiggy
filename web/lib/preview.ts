import type { PreviewOrder } from "./api/types";
import { formatINR } from "./format";

export function previewState(
  p: PreviewOrder,
  now: number,
  ticked: boolean,
): { expired: boolean; canPlace: boolean } {
  const expired = now >= Date.parse(p.expires_at);
  const canPlace = !expired && (!p.requires_extra_confirmation || ticked);
  return { expired, canPlace };
}

export function confirmMessage(p: PreviewOrder): string {
  return p.requires_extra_confirmation
    ? `Yes, place the order for ${formatINR(p.total_inr)}`
    : "yes";
}
