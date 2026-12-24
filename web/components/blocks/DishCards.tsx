"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { DietMark } from "@/components/food/DietMark";
import { Price } from "@/components/food/Price";
import { SpiceMarks } from "@/components/food/SpiceMarks";
import { Icon } from "@/components/ui/Icon";
import { TextButton } from "@/components/ui/TextButton";
import type { MenuDish } from "@/lib/api/types";
import { dishPhoto, splitDishName } from "@/lib/dishPhoto";
import { useGenie } from "@/lib/state/GenieProvider";

const MESSAGE_MS = 4000;
// 200px leaves part of the next card showing in the 680px column, so it reads as "more".
const CARD_PX = 200;
const GAP_PX = 12;

/** The photo, or a paper-2 tile with the dish's first letter when there is none or it fails to load. */
export function DishPhoto({ name, faded = false }: { name: string; faded?: boolean }) {
  const src = dishPhoto(name);
  const [failed, setFailed] = useState(false);
  const showImage = src !== null && !failed;
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-md bg-paper-2">
      {showImage ? (
        <Image
          src={src}
          alt={name}
          width={480}
          height={360}
          unoptimized
          loading="lazy"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${faded ? "opacity-40" : ""}`}
        />
      ) : (
        <div
          data-testid="dish-tile"
          aria-hidden="true"
          className="grid h-full w-full place-items-center font-display text-[48px] leading-none text-ink-2"
        >
          {name.trim().charAt(0).toUpperCase()}
        </div>
      )}
    </div>
  );
}

function DishCard({
  dish: d,
  notice,
  onAdd,
  onSwitch,
  grid,
  orderable,
}: {
  dish: MenuDish;
  notice: string | null;
  onAdd: () => void;
  /** Set when the cart holds another restaurant's dishes: empties it and adds this one. */
  onSwitch: (() => void) | null;
  grid: boolean;
  orderable: boolean;
}) {
  const { title, size } = splitDishName(d.name);
  return (
    <li
      onFocus={(e) => e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" })}
      className={`flex flex-col rounded-md border border-rule bg-paper ${grid ? "min-w-0" : "w-[200px] shrink-0 snap-start scroll-mx-1"}`}
    >
      <div className="relative">
        <DishPhoto name={d.name} faded={!d.safe_for_user} />
        <span className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-sm bg-paper">
          <DietMark veg={d.veg} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 font-medium leading-snug text-ink">{title}</p>
        {size && <p className="text-[12px] leading-tight text-ink-2">{size}</p>}
        {/* Many menus list a dish twice under one name; these are what tells the two apart. */}
        <p className="text-[12px] leading-tight tabular-nums text-ink-2">
          Rated {d.rating.toFixed(1)} · {d.prep_time_min} min prep
        </p>
        <SpiceMarks level={d.spice_level} />
        {d.allergens.length > 0 && (
          <p className="text-[12px] leading-snug text-ink-2">{d.allergens.join(", ").replaceAll("_", " ")}</p>
        )}
        {!d.safe_for_user && d.blocked_reasons.length > 0 && (
          <p className="text-[13px] leading-snug text-chili">{d.blocked_reasons.join(" ")}</p>
        )}
        <p aria-live="polite" className="text-[12px] text-ink-2">
          {notice}
        </p>
        {onSwitch && (
          <TextButton onClick={onSwitch} className="-ml-2 min-h-8 self-start text-[13px]">
            Start a new cart
          </TextButton>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <Price value={d.price_inr} className="text-ink" />
          <TextButton
            disabled={!d.safe_for_user || !orderable}
            aria-label={`Add ${d.name}`}
            onClick={onAdd}
            className="-mr-2"
          >
            Add
          </TextButton>
        </div>
      </div>
    </li>
  );
}

/** One restaurant's dishes as photo cards: a row that scrolls sideways, or with `grid` all of them in view, for a full menu. */
export function DishCards({
  dishes,
  label,
  grid = false,
  orderable = true,
}: {
  dishes: MenuDish[];
  label: string;
  grid?: boolean;
  /** False when the restaurant is closed. */
  orderable?: boolean;
}) {
  const { editCart, cart } = useGenie();
  const [shownId, setShownId] = useState<string | null>(null);
  const [otherCart, setOtherCart] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState({ prev: false, next: false });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const prev = el.scrollLeft > 1;
    const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((m) => (m.prev === prev && m.next === next ? m : { prev, next }));
  }, []);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, dishes.length]);

  function scrollBy(dir: -1 | 1) {
    const el = scroller.current;
    if (!el) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * 2 * (CARD_PX + GAP_PX), behavior: reduced ? "auto" : "smooth" });
  }

  async function add(id: string, clearFirst = false) {
    const code = await (clearFirst ? editCart(id, 1, "increment", true) : editCart(id, 1, "increment"));
    setShownId(id);
    setOtherCart(code === "DIFFERENT_RESTAURANT");
    if (timer.current) clearTimeout(timer.current);
    if (code === "DIFFERENT_RESTAURANT") return; // stays until the user decides
    timer.current = setTimeout(() => setShownId(null), MESSAGE_MS);
  }

  const cards = dishes.map((d) => (
    <DishCard
      key={d.dish_id}
      dish={d}
      grid={grid}
      orderable={orderable}
      notice={shownId === d.dish_id ? cart.notice : null}
      onAdd={() => void add(d.dish_id)}
      onSwitch={otherCart && shownId === d.dish_id ? () => void add(d.dish_id, true) : null}
    />
  ));
  if (grid)
    return (
      <ul aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards}
      </ul>
    );

  return (
    <div className="relative min-w-0 max-w-full">
      <div
        ref={scroller}
        role="group"
        aria-label={label}
        onScroll={measure}
        className="quiet-scroll max-w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain pb-1"
      >
        <ul className="flex w-max items-stretch" style={{ gap: GAP_PX }}>
          {cards}
        </ul>
      </div>
      {more.prev && (
        <button
          type="button"
          aria-label="Show previous dishes"
          onClick={() => scrollBy(-1)}
          className="absolute left-1 top-[72px] hidden h-8 w-8 items-center justify-center rounded-sm border border-rule bg-paper text-ink md:flex"
        >
          <Icon icon={ChevronLeft} />
        </button>
      )}
      {more.next && (
        <button
          type="button"
          aria-label="Show next dishes"
          onClick={() => scrollBy(1)}
          className="absolute right-1 top-[72px] hidden h-8 w-8 items-center justify-center rounded-sm border border-rule bg-paper text-ink md:flex"
        >
          <Icon icon={ChevronRight} />
        </button>
      )}
    </div>
  );
}