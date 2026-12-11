import { useCallback, useState } from "react";

import { warsawLocalToIso } from "@/lib/dates";
import type { CreateEventErrors, CreateEventField } from "@/lib/event-schema";
import { isInsideArea } from "@/lib/map-config";
import type { CreateEventCommand, EventDTO, TagSlug } from "@/types";

export type CreateEventStatus = "idle" | "placing" | "editing" | "submitting";

export interface DraftPosition {
  lat: number;
  lng: number;
}

/** The values the create form holds; `startsAtLocal` is the raw `datetime-local` value (Warsaw wall clock). */
export interface CreateEventFormValues {
  title: string;
  description: string;
  startsAtLocal: string;
  tags: TagSlug[];
}

const FIELDS: readonly CreateEventField[] = ["title", "description", "startsAt", "location", "tags"];

const OUTSIDE_AREA_MESSAGE = "Wybierz miejsce we Włochach.";
const MISSING_DATE_MESSAGE = "Podaj datę i godzinę.";
const INVALID_FORM_MESSAGE = "Nieprawidłowe dane formularza.";
const SAVE_FAILED_MESSAGE = "Nie udało się zapisać wydarzenia. Spróbuj ponownie.";
const SESSION_EXPIRED_MESSAGE = "Sesja wygasła. Zaloguj się ponownie.";
const NETWORK_ERROR_MESSAGE = "Brak połączenia z serwerem. Spróbuj ponownie.";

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

/**
 * Create-event flow: idle → placing → editing → submitting → idle.
 * The form values live in the form component; every error path returns to `editing` so they are kept.
 */
export function useCreateEvent() {
  const [status, setStatus] = useState<CreateEventStatus>("idle");
  const [draftPosition, setDraftPosition] = useState<DraftPosition | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CreateEventErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setStatus("idle");
    setDraftPosition(null);
    setFieldErrors({});
    setFormError(null);
  }, []);

  const startPlacing = useCallback(() => {
    setDraftPosition(null);
    setFieldErrors({});
    setFormError(null);
    setStatus("placing");
  }, []);

  /** Accepts the pin only inside Włochy; otherwise stays in `placing` with a hint (shown via formError). */
  const placeDraft = useCallback((position: DraftPosition) => {
    if (!isInsideArea(position.lat, position.lng)) {
      setFormError(OUTSIDE_AREA_MESSAGE);
      return;
    }
    setFormError(null);
    setDraftPosition(position);
    setStatus("editing");
  }, []);

  /** Returns the created event on success, otherwise null (with errors set and status back to `editing`). */
  const submit = useCallback(
    async (form: CreateEventFormValues): Promise<EventDTO | null> => {
      if (!draftPosition) return null;

      const startsAt = warsawLocalToIso(form.startsAtLocal);
      if (startsAt === null) {
        setFieldErrors({ startsAt: MISSING_DATE_MESSAGE });
        setFormError(null);
        return null;
      }

      const command: CreateEventCommand = {
        title: form.title,
        description: form.description,
        startsAt,
        lat: draftPosition.lat,
        lng: draftPosition.lng,
        tags: form.tags,
      };

      setStatus("submitting");
      setFieldErrors({});
      setFormError(null);

      let response: Response;
      try {
        response = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        });
      } catch {
        setFormError(NETWORK_ERROR_MESSAGE);
        setStatus("editing");
        return null;
      }

      const body = await readJson(response);

      if (response.status === 201 && isRecord(body)) {
        reset();
        return body as unknown as EventDTO;
      }

      if (response.status === 400 && isRecord(body) && isRecord(body.errors)) {
        const errors = body.errors;
        const mapped: CreateEventErrors = {};
        for (const field of FIELDS) {
          const message = errors[field];
          if (typeof message === "string") mapped[field] = message;
        }
        setFieldErrors(mapped);
        // A malformed-body error (or one with no known field) has nowhere to go but the form-level message.
        if (Object.keys(mapped).length === 0) {
          setFormError(typeof errors.body === "string" ? errors.body : INVALID_FORM_MESSAGE);
        }
        setStatus("editing");
        return null;
      }

      if (response.status === 401) {
        setFormError(SESSION_EXPIRED_MESSAGE);
      } else {
        setFormError(isRecord(body) && typeof body.message === "string" ? body.message : SAVE_FAILED_MESSAGE);
      }
      setStatus("editing");
      return null;
    },
    [draftPosition, reset],
  );

  return { status, draftPosition, fieldErrors, formError, startPlacing, placeDraft, cancel: reset, submit };
}
