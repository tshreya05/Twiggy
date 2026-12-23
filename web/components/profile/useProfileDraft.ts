"use client";

import { useCallback, useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { Diet, Profile } from "@/lib/api/types";
import { useGenie } from "@/lib/state/GenieProvider";

/** The answers while they are being edited. City and diet are null until the user picks one; so are allergies for
 *  someone else, whose "none" must be a choice. `name` is set only for someone else. */
export interface ProfileDraft {
  name?: string;
  city: string | null;
  address: string;
  diet: Diet | null;
  allergens: string[] | null;
  budget: string;
}

export function draftFrom(p: Profile): ProfileDraft {
  return {
    city: p.city,
    // "Pune (city centre)" is the server's stand-in for no address. Left in, it would survive a change of city.
    address: p.address === `${p.city} (city centre)` ? "" : (p.address ?? ""),
    diet: p.diet,
    allergens: p.allergens,
    budget: String(p.default_budget_inr),
  };
}

export const EMPTY_PERSON: ProfileDraft = { name: "", city: null, address: "", diet: null, allergens: null, budget: "" };

/** Loads the profile and saves edits to it, or a new person when the draft has a name. */
export function useProfile() {
  const { setProfile } = useGenie();
  const [loaded, setLoaded] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getApi()
      .getMe()
      .then((p) => alive && setLoaded(p))
      .catch((err: unknown) => {
        if (!alive || (err instanceof ApiError && err.kind === "unauthorized")) return;
        setLoadError(err instanceof ApiError ? err.message : MESSAGES.generic);
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Returns true when saved. The draft must have a city, a diet and a valid budget. */
  const save = useCallback(
    async (draft: ProfileDraft): Promise<boolean> => {
      if (!draft.city || !draft.diet || !draft.allergens) return false;
      setSaving(true);
      setSaveError(null);
      try {
        const details = {
          city: draft.city,
          diet: draft.diet,
          allergens: draft.allergens,
          default_budget_inr: Number(draft.budget.trim()),
        };
        const address = draft.address.trim();
        const result =
          draft.name === undefined
            ? await getApi().updateMe({
                name: loaded?.name ?? null,
                email: loaded?.email ?? null,
                person_id: loaded?.person_id,
                address: address || null,
                ...details,
              })
            : await getApi().addPerson({ name: draft.name.trim(), address, ...details });
        setLoaded(result);
        setProfile(result);
        return true;
      } catch (err) {
        if (!(err instanceof ApiError && err.kind === "unauthorized")) {
          setSaveError(err instanceof ApiError ? err.message : MESSAGES.generic);
        }
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loaded, setProfile],
  );

  const clearSaveError = useCallback(() => setSaveError(null), []);
  return { loaded, loadError, saving, saveError, save, clearSaveError };
}
