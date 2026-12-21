import { CircleAlert } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import type { Violation } from "@/lib/api/types";

/** Server violations as small chilli notes with an icon. */
export function Violations({ violations }: { violations: Violation[] }) {
  if (violations.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {violations.map((v, i) => (
        <li key={`${v.kind}-${v.dish_id ?? ""}-${i}`} className="flex items-start gap-2 text-[13px] text-chili">
          <Icon icon={CircleAlert} size={16} className="mt-0.5 shrink-0" />
          <span>{v.message}</span>
        </li>
      ))}
    </ul>
  );
}
