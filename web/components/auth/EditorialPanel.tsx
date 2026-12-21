import { Wordmark } from "@/components/brand/Wordmark";

/** Left panel of the auth pages: wordmark, tagline and a typeset sample exchange as a pull quote. */
export function EditorialPanel() {
  return (
    <aside className="flex flex-col justify-between gap-10 border-b border-rule bg-paper-2 px-6 py-8 lg:min-h-dvh lg:border-b-0 lg:border-r lg:px-14 lg:py-14">
      <Wordmark className="text-[32px] lg:text-[40px]" />
      <div className="hidden max-w-md flex-col gap-8 lg:flex">
        <p className="font-display text-[34px] leading-tight text-ink">
          Tell us what you&apos;re craving. We&apos;ll handle the rest — safely.
        </p>
        <figure className="border-l-2 border-ink pl-5">
          <blockquote className="flex flex-col gap-3 font-display text-[19px] italic leading-snug text-ink">
            <p>&ldquo;Something spicy under 300, veg. And nothing with peanuts.&rdquo;</p>
            <p className="text-ink-2">
              &ldquo;Schezwan Fried Rice from Dosa Point 35, ₹272. Checked against your allergens before it touched your cart.&rdquo;
            </p>
          </blockquote>
          <figcaption className="label mt-4 text-ink-2">A sample exchange</figcaption>
        </figure>
      </div>
      <p className="text-[15px] text-ink-2 lg:hidden">Tell us what you&apos;re craving. We&apos;ll handle the rest — safely.</p>
    </aside>
  );
}
