import { Wordmark } from "@/components/brand/Wordmark";
import { GenieDemo } from "@/components/auth/GenieDemo";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

/** Left panel of the auth pages: the brand name, one line on what it does, and Genie at work. */
export function EditorialPanel() {
  return (
    <aside className="relative flex flex-col gap-6 overflow-hidden border-b border-rule bg-paper-2 px-6 pb-8 pt-10 lg:min-h-dvh lg:justify-between lg:border-b-0 lg:border-r lg:px-14 lg:py-10">
      <p className="label hidden text-ink-3 lg:block">Food ordering, with Genie</p>

      <div className="flex flex-col gap-5">
        <h2 className="leading-[0.85]">
          <Wordmark className="block text-[76px] tracking-[-0.02em] sm:text-[96px] lg:text-[clamp(96px,min(10.5vw,16vh),168px)]" />
        </h2>
        <p className="max-w-[30ch] font-display text-[21px] leading-snug text-ink-2 lg:text-[24px]">
          Say what you&apos;re craving. Genie checks every dish against how you eat before it reaches your cart.
        </p>
      </div>

      <div className="hidden lg:block">
        <GenieDemo />
      </div>

      <p className="label hidden text-ink-3 lg:block">{CITIES.join("  ·  ")}</p>
    </aside>
  );
}
