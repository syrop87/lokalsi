import { useCallback, useState } from "react";

import { NETWORK_ERROR_MESSAGE, SESSION_EXPIRED_MESSAGE } from "@/lib/participation-response";
import type { ProfileErrors, ProfileField } from "@/lib/profile-schema";
import type { ProfileDTO, TagSlug } from "@/types";

export type ProfileFormStatus = "idle" | "saving" | "saved";

/** The values the form holds; an empty `bio` clears the self-description. */
export interface ProfileFormValues {
  name: string;
  bio: string;
  hobbies: TagSlug[];
}

const FIELDS: readonly ProfileField[] = ["name", "bio", "hobbies"];

const INVALID_FORM_MESSAGE = "Nieprawidłowe dane formularza.";
const SAVE_FAILED_MESSAGE = "Nie udało się zapisać profilu. Spróbuj ponownie.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toFormValues(profile: ProfileDTO): ProfileFormValues {
  return { name: profile.name ?? "", bio: profile.bio ?? "", hobbies: profile.hobbies };
}

/** The own-profile form: values, errors and saving. Every error keeps what the user typed. */
export function useProfileForm(initial: ProfileDTO) {
  const [values, setValues] = useState<ProfileFormValues>(() => toFormValues(initial));
  const [status, setStatus] = useState<ProfileFormStatus>("idle");
  const [fieldErrors, setFieldErrors] = useState<ProfileErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const update = useCallback(<K extends ProfileField>(field: K, value: ProfileFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    setStatus("idle");
  }, []);

  const toggleHobby = useCallback((slug: TagSlug) => {
    setValues((current) => ({
      ...current,
      hobbies: current.hobbies.includes(slug)
        ? current.hobbies.filter((hobby) => hobby !== slug)
        : [...current.hobbies, slug],
    }));
    setStatus("idle");
  }, []);

  /** Returns whether the profile was saved. */
  const save = useCallback(async (): Promise<boolean> => {
    setStatus("saving");
    setFieldErrors({});
    setFormError(null);

    let response: Response;
    try {
      response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
      setStatus("idle");
      return false;
    }

    const body = await readJson(response);

    if (response.status === 200 && isRecord(body)) {
      // Show what was stored (e.g. trimmed), not what was typed.
      setValues(toFormValues(body as unknown as ProfileDTO));
      setStatus("saved");
      return true;
    }

    setStatus("idle");
    if (response.status === 400 && isRecord(body) && isRecord(body.errors)) {
      const mapped: ProfileErrors = {};
      for (const field of FIELDS) {
        const message = body.errors[field];
        if (typeof message === "string") mapped[field] = message;
      }
      setFieldErrors(mapped);
      if (Object.keys(mapped).length === 0) setFormError(INVALID_FORM_MESSAGE);
    } else if (response.status === 401) {
      setFormError(SESSION_EXPIRED_MESSAGE);
    } else {
      setFormError(isRecord(body) && typeof body.message === "string" ? body.message : SAVE_FAILED_MESSAGE);
    }
    return false;
  }, [values]);

  return { values, status, fieldErrors, formError, update, toggleHobby, save };
}
