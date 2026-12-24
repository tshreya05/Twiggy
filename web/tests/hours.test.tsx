import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RestaurantLine } from "@/components/blocks/RestaurantList";
import type { RestaurantSummary } from "@/lib/api/types";
import { usualHours } from "@/lib/hours";

/** A moment given in India time. */
const ist = (time: string) => new Date(`2026-12-24T${time}:00+05:30`);
const opens = (hours: string, time: string) => usualHours(hours, ist(time))?.opens;

describe("usualHours", () => {
  it("handles hours that run past midnight", () => {
    expect(usualHours("18:00-02:00", ist("11:19"))).toEqual({ hours: "6 pm to 2 am", opens: "6 pm" });
    for (const t of ["18:00", "23:59", "00:00", "01:59"]) expect(opens("18:00-02:00", t)).toBeNull();
    expect(opens("18:00-02:00", "02:00")).toBe("6 pm");
  });

  it("handles hours within a day", () => {
    for (const t of ["10:00", "22:59"]) expect(opens("10:00-23:00", t)).toBeNull();
    for (const t of ["09:59", "23:00", "03:00"]) expect(opens("10:00-23:00", t)).toBe("10 am");
    expect(usualHours("10:30-00:00", ist("12:00"))?.hours).toBe("10:30 am to 12 am");
  });

  it("says nothing without hours it can read", () => {
    for (const h of [undefined, "", "all day"]) expect(usualHours(h, ist("12:00"))).toBeNull();
  });
});

describe("the restaurant row", () => {
  afterEach(() => vi.useRealTimers());

  function row(is_open: boolean) {
    vi.useFakeTimers({ now: ist("11:19"), toFake: ["Date"] });
    const host = document.createElement("div");
    const r = { restaurant_id: "R010", name: "Tiffin Hub 10", cuisine: "South Indian", city: "Hyderabad", rating: 4.6, is_open,
      open_hours: "18:00-02:00", distance_km: 4, eta_min: 30, cheapest_dish_inr: 200, matching_dish_count: 1 } as RestaurantSummary;
    const root = createRoot(host);
    act(() => root.render(<RestaurantLine r={r} />));
    const text = host.textContent ?? "";
    act(() => root.unmount());
    return text;
  }

  it("shows the hours, and says when an evening restaurant opens", () => {
    expect(row(true)).toContain("6 pm to 2 am");
    expect(row(true)).toContain("Usually opens at 6 pm");
  });

  it("leaves the note out when the restaurant takes no orders at all", () => {
    expect(row(false)).toContain("CLOSED");
    expect(row(false)).not.toContain("Usually opens");
  });
});
