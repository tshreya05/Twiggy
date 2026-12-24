import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewPerson, PersonSummary, Profile } from "@/lib/api/types";

const base: Profile = {
  name: "Asha", email: "asha@example.com", city: "Pune", address: null, diet: "veg", allergens: [], default_budget_inr: 500,
};
const updateMe = vi.fn(async (p: Profile) => p);
const setProfile = vi.fn();
vi.mock("@/lib/api", () => ({ getApi: () => ({ getMe: async () => base, updateMe, addPerson, listPeople: async () => people }) }));
const push = vi.fn();
const switchPerson = vi.fn(async () => {});
const alone: PersonSummary[] = [{ person_id: "me", name: "Me", city: "Pune", is_active: true }];
let people = alone;
const addPerson = vi.fn(async (p: NewPerson): Promise<Profile> => ({ ...base, ...p, name: base.name, person_id: "p1", ordering_for: p.name }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/state/GenieProvider", () => ({ useGenie: () => ({ setProfile, switchPerson, cart: { view: null } }) }));

import { ProfileCards } from "@/components/profile/ProfileCards";
import { ProfileDeck } from "@/components/profile/ProfileDeck";
import { draftFrom } from "@/components/profile/useProfileDraft";
import { newPersonDetails } from "@/lib/state/newPerson";
import { HttpApi } from "@/lib/api/http";
import { tokenStore } from "@/lib/api/token";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
async function mount(ui: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(ui));
}
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const click = (el: Element) => act(async () => (el as HTMLElement).click());
const pick = (value: string) => click(host.querySelector(`input[value="${value}"]`)!);
const title = () => host.querySelector("h2")?.textContent;

beforeEach(() => {
  vi.clearAllMocks();
  people = alone;
});
afterEach(async () => {
  if (host?.isConnected) {
    await act(async () => root.unmount());
    host.remove();
  }
  vi.unstubAllGlobals();
});

describe("setup deck", () => {
  it("asks one question per card, then saves the reviewed answers", async () => {
    const onDone = vi.fn();
    await mount(<ProfileDeck onDone={onDone} />);
    await pick("Mumbai");
    await click(button("Next"));
    expect(title()).toBe("How do you eat?");
    await pick("jain");
    await click(button("Next"));
    await click(button("tree nut"));
    await click(button("Next"));
    await click(button("1,000"));
    await click(button("Next"));
    expect(host.textContent).toContain("No tree nut");
    expect(updateMe).not.toHaveBeenCalled();
    await click(button("Start ordering"));
    expect(updateMe).toHaveBeenCalledWith({
      ...base, city: "Mumbai", diet: "jain", allergens: ["tree_nut"], default_budget_inr: 1000,
    });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("does not assume a city or diet, and keeps answers when going back", async () => {
    await mount(<ProfileDeck onDone={() => {}} />);
    await click(button("Next"));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Pick your city");
    await pick("Delhi");
    await click(button("Next"));
    await click(button("Next"));
    expect(title()).toBe("How do you eat?");
    await click(button("Back"));
    expect(host.querySelector<HTMLInputElement>('input[value="Delhi"]')!.checked).toBe(true);
  });

  it("returns to the review card after changing one answer", async () => {
    await mount(<ProfileDeck onDone={() => {}} />);
    await pick("Delhi");
    await click(button("Next"));
    await pick("veg");
    for (let i = 0; i < 3; i++) await click(button("Next"));
    await click(host.querySelector('[aria-label="Change diet"]')!);
    await pick("nonveg");
    await click(button("Done"));
    expect(title()).toBe("Does this look right?");
    expect(host.textContent).toContain("Non-vegetarian");
  });
});

describe("profile cards", () => {
  it("saves the one answer that was changed", async () => {
    await mount(<ProfileCards />);
    await click(button("Allergies"));
    await click(button("peanut"));
    await click(button("Save"));
    expect(updateMe).toHaveBeenCalledWith({ ...base, allergens: ["peanut"] });
    expect(button("Allergies").textContent).toContain("No peanut");
  });

  it("cancel leaves the saved answer alone", async () => {
    await mount(<ProfileCards />);
    await click(button("Diet"));
    await pick("nonveg");
    await click(button("Cancel"));
    expect(button("Diet").textContent).toContain("Vegetarian");
    expect(updateMe).not.toHaveBeenCalled();
  });
});

describe("a new city", () => {
  const changeCity = async () => {
    await mount(<ProfileCards />);
    await click(button("Delivery"));
    await pick("Chennai");
    await click(button("Save"));
  };

  it("asks whether they moved, and saves only then", async () => {
    await changeCity();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Have you moved, or are you ordering for someone else?");
    expect(updateMe).not.toHaveBeenCalled();
    await click(button("I've moved"));
    expect(updateMe).toHaveBeenCalledWith({ ...base, city: "Chennai" });
  });

  it("offers the people already saved, and switches without saving the typed address", async () => {
    people = [...alone, { person_id: "p1", name: "Mum", city: "Chennai", is_active: false }];
    await changeCity();
    expect(button("It's for me")).toBeUndefined(); // already ordering for me
    await click(button("It's for Mum · Chennai"));
    expect(switchPerson).toHaveBeenCalledWith("p1");
    expect(push).toHaveBeenCalledWith("/");
    expect(updateMe).not.toHaveBeenCalled();
  });

  it("for someone else: leaves this profile alone and starts theirs with that city and nothing else filled in", async () => {
    await changeCity();
    await click(button("Someone else"));
    expect(updateMe).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/people/new");
    expect(newPersonDetails()).toEqual({ city: "Chennai", address: "" });
    await act(async () => root.unmount());
    host.remove();

    const onDone = vi.fn();
    await mount(<ProfileDeck forSomeoneElse onDone={onDone} />);
    const type = (el: HTMLInputElement | HTMLTextAreaElement, text: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, text);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const refused = async (why: string) => {
      await click(button("Next"));
      expect(host.querySelector('[role="alert"]')?.textContent).toContain(why);
    };
    await refused("Add their name");
    await type(host.querySelector("input")!, " Mum ");
    await click(button("Next"));
    expect(host.querySelector<HTMLInputElement>('input[value="Chennai"]')!.checked).toBe(true);
    await refused("Add their address");
    await type(host.querySelector("textarea")!, "5 Beach Road");
    await click(button("Next"));
    await refused("Pick one");
    await pick("veg");
    await click(button("Next"));
    expect(button("No allergies").getAttribute("aria-pressed")).toBe("false");
    await refused("Pick any that apply");
    await click(button("dairy"));
    await click(button("Next"));
    await refused("Enter a budget");
    await click(button("500"));
    await click(button("Next"));
    expect(addPerson).not.toHaveBeenCalled();
    await click(button("Order for Mum"));
    expect(addPerson).toHaveBeenCalledWith({
      name: "Mum", city: "Chennai", address: "5 Beach Road", diet: "veg", allergens: ["dairy"], default_budget_inr: 500,
    });
    expect(updateMe).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledOnce();
  });
});

it("treats the city-centre stand-in as no address", () => {
  expect(draftFrom({ ...base, address: "Pune (city centre)" }).address).toBe("");
  expect(draftFrom({ ...base, address: "4 Lane, Pune" }).address).toBe("4 Lane, Pune");
});

describe("sign-in errors", () => {
  const reply = (error: string, message: string) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error, message }), { status: 401 })));

  it("a wrong password shows the server's message and does not end a session", async () => {
    tokenStore.set("t");
    reply("INVALID_CREDENTIALS", "That email and password don't match.");
    await expect(new HttpApi().login({ email: "a@b.co", password: "x" })).rejects.toMatchObject({
      kind: "http", message: "That email and password don't match.",
    });
    expect(tokenStore.get()).toBe("t");
  });

  it("an expired token still ends the session", async () => {
    tokenStore.set("t");
    reply("UNAUTHENTICATED", "Please sign in again.");
    await expect(new HttpApi().getMe()).rejects.toMatchObject({ kind: "unauthorized" });
    expect(tokenStore.get()).toBeNull();
  });
});
