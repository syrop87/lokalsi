import { z } from "zod";

import { isInsideArea } from "@/lib/map-config";
import { isTagSlug, type TagSlug } from "@/lib/tags";
import type { CreateEventCommand } from "@/types";

export type CreateEventField = "title" | "description" | "startsAt" | "location" | "tags";
export type CreateEventErrors = Partial<Record<CreateEventField, string>>;

export type ParseCreateEventResult =
  { ok: true; command: CreateEventCommand } | { ok: false; errors: CreateEventErrors };

const MESSAGES: Record<CreateEventField, string> = {
  title: "Podaj tytuł (maks. 80 znaków).",
  description: "Dodaj opis (maks. 1000 znaków).",
  startsAt: "Data musi być w przyszłości.",
  location: "Wybierz miejsce we Włochach.",
  tags: "Wybierz co najmniej jeden tag.",
};

export function createEventSchema(now: Date) {
  return z
    .object({
      title: z.string().trim().min(1).max(80),
      description: z.string().trim().min(1).max(1000),
      startsAt: z.iso.datetime({ offset: true }).refine((value) => Date.parse(value) > now.getTime()),
      lat: z.number(),
      lng: z.number(),
      tags: z
        .array(z.string())
        .min(1)
        .refine((tags) => new Set(tags).size === tags.length)
        .refine((tags): tags is TagSlug[] => tags.every(isTagSlug)),
    })
    .refine((event) => isInsideArea(event.lat, event.lng), { path: ["location"] });
}

function fieldOf(path: readonly PropertyKey[]): CreateEventField | null {
  const key = path[0];
  if (key === "lat" || key === "lng" || key === "location") return "location";
  if (key === "title" || key === "description" || key === "startsAt" || key === "tags") return key;
  return null;
}

/** Validates an untrusted create-event payload against the rules of the API. Never throws. */
export function parseCreateEvent(input: unknown, now: Date): ParseCreateEventResult {
  // A non-object body is treated as empty, so every field reports its own error.
  const candidate = typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};
  const result = createEventSchema(now).safeParse(candidate);

  if (result.success) {
    const { title, description, startsAt, lat, lng, tags } = result.data;
    return { ok: true, command: { title, description, startsAt, lat, lng, tags } };
  }

  const errors: CreateEventErrors = {};
  for (const issue of result.error.issues) {
    const field = fieldOf(issue.path);
    if (field) errors[field] ??= MESSAGES[field];
  }
  return { ok: false, errors };
}
