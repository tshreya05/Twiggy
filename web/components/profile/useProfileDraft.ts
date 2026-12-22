"use client";

import { useCallback, useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { Diet, Profile } from "@/lib/api/types";
import { useGenie } from "@/lib/state/GenieProvider";

/** The answers while they are being edited. City and diet are null until the user picks one. */
export interface ProfileDraft {
  city: string | null;
  address: string;
  diet: Diet | null;
  allergens: string[];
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

/** Loads the profile and saves edits to it. */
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
      if (!draft.city || !draft.diet) return false;
      setSaving(true);
      setSaveError(null);
      try {
        const result = await getApi().updateMe({
          name: loaded?.name ?? null,
          email: loaded?.email ?? null,
          city: draft.city,
          address: draft.address.trim() || null,
          diet: draft.diet,
          allergens: draft.allergens,
          default_budget_inr: Number(draft.budget.trim()),
        });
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
