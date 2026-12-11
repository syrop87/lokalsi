import { z } from "zod";

/**
 * The name other users see. Also enforced by the profiles_display_name_check constraint and the
 * signup trigger in supabase/migrations/*_event_authors.sql (kept in sync by a test).
 */
export const DISPLAY_NAME_MAX = 40;

const DISPLAY_NAME_MESSAGE = `Podaj imię (maks. ${DISPLAY_NAME_MAX} znaków, bez znaku @).`;

const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(DISPLAY_NAME_MAX)
  // No "@": an email address must never be shown to other users, not even as a name.
  .refine((name) => !name.includes("@"));

export type ParseDisplayNameResult = { ok: true; name: string } | { ok: false; error: string };

/** Validates a name typed by the user; returns it trimmed. */
export function parseDisplayName(input: unknown): ParseDisplayNameResult {
  const result = displayNameSchema.safeParse(input);
  return result.success ? { ok: true, name: result.data } : { ok: false, error: DISPLAY_NAME_MESSAGE };
}

/** Shown instead of a creator who has no name yet. */
export const AUTHOR_FALLBACK = "Sąsiad(ka)";

/** The creator's name as other users see it. */
export function authorLabel(authorName: string | null): string {
  return authorName ?? AUTHOR_FALLBACK;
}
