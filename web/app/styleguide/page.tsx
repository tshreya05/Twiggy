import { notFound } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { DishPhoto } from "@/components/blocks/DishCards";
import { PHOTO_FOODS, dishSlug } from "@/lib/dishPhoto";
import { DietMark } from "@/components/food/DietMark";
import { Price } from "@/components/food/Price";
import { SpiceMarks } from "@/components/food/SpiceMarks";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextButton } from "@/components/ui/TextButton";

const SWATCHES: { name: string; bg: string; text: string }[] = [
  { name: "paper", bg: "bg-paper", text: "text-ink" },
  { name: "paper-2", bg: "bg-paper-2", text: "text-ink" },
  { name: "rule", bg: "bg-rule", text: "text-ink" },
  { name: "ink", bg: "bg-ink", text: "text-paper" },
  { name: "ink-2", bg: "bg-ink-2", text: "text-paper" },
  { name: "ink-3", bg: "bg-ink-3", text: "text-paper" },
  { name: "chili", bg: "bg-chili", text: "text-paper" },
  { name: "veg", bg: "bg-veg", text: "text-paper" },
  { name: "nonveg", bg: "bg-nonveg", text: "text-paper" },
  { name: "saffron", bg: "bg-saffron", text: "text-ink" },
  { name: "saffron-tint", bg: "bg-saffron-tint", text: "text-ink" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-rule py-8">
      <Label as="h2" className="mb-4 block">
        {title}
      </Label>
      {children}
    </section>
  );
}

export default function StyleguidePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto max-w-3xl px-8 py-12">
      <Wordmark className="text-[32px]" />
      <p className="mt-2 text-[13px] text-ink-2">Development styleguide. Not available in production builds.</p>

      <Section title="Palette">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SWATCHES.map((s) => (
            <div key={s.name} className={`${s.bg} ${s.text} rounded-sm border border-rule p-3 text-[13px]`}>
              {s.name}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type scale">
        <div className="flex flex-col gap-3">
          <p className="font-display text-[32px] leading-tight">Empty-state greeting, Newsreader 32</p>
          <p className="font-display text-[22px]">Section title, Newsreader 22</p>
          <p className="text-[15px]">Body, IBM Plex Sans 15</p>
          <p className="text-[13px]">Small text, IBM Plex Sans 13</p>
          <Label>Label, 11px</Label>
          <p className="font-mono text-[12px] text-ink-3">trace: search_restaurants, IBM Plex Mono 12</p>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Place order</Button>
          <Button disabled>Place order</Button>
          <Button variant="ghost">Change something</Button>
          <Button variant="ghost" disabled>
            Cancel order
          </Button>
          <TextButton>Add</TextButton>
          <TextButton disabled>Add</TextButton>
        </div>
      </Section>

      <Section title="Food marks and prices">
        <div className="flex flex-col gap-3 text-[15px]">
          <div className="flex items-center gap-2">
            <DietMark veg /> Misal Pav <Price value={155} className="ml-auto" />
          </div>
          <div className="flex items-center gap-2">
            <DietMark veg={false} /> Butter Chicken <Price value={2240} className="ml-auto" />
          </div>
          <div className="flex items-center gap-2">
            <Price value={1234567} /> <Price value={0} /> <Price value={284.6} />
          </div>
          <div className="flex flex-col gap-1">
            {[0, 1, 3, 5].map((n) => (
              <SpiceMarks key={n} level={n} />
            ))}
          </div>
        </div>
      </Section>

      <Section title="Notices">
        <div className="flex flex-col gap-3">
          <Notice>Added Misal Pav to your cart.</Notice>
          <Notice tone="error">You seem to be offline. Check your connection and try again.</Notice>
        </div>
      </Section>

      <Section title="Dish photos">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {PHOTO_FOODS.map((food) => (
            <li key={food} className="overflow-hidden rounded-md border border-rule bg-paper">
              <DishPhoto name={food} />
              <p className="p-2 text-[13px] leading-snug text-ink">
                {food}
                <span className="block font-mono text-[11px] text-ink-2">{dishSlug(food)}</span>
              </p>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Skeleton">
        <Skeleton lines={4} />
      </Section>
    </main>
  );
}
