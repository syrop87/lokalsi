import { z } from "zod";

import { parseDisplayName } from "@/lib/display-name";
import { HOBBY_TAG_SLUGS, type TagSlug } from "@/lib/tags";
import type { UpdateProfileCommand } from "@/types";

export type ProfileField = "name" | "bio" | "hobbies";
export type ProfileErrors = Partial<Record<ProfileField, string>>;

export type ParseProfileResult = { ok: true; command: UpdateProfileCommand } | { ok: false; errors: ProfileErrors };

/** Also enforced by the profiles_bio_check DB constraint (kept in sync by a test). */
export const BIO_MAX_LENGTH = 300;

const BIO_MESSAGE = `Opis może mieć maks. ${BIO_MAX_LENGTH} znaków.`;
const HOBBIES_MESSAGE = "Wybierz hobby z listy.";

// "@" is allowed here, unlike in names: sharing contact details is the owner's choice.
const bioSchema = z.string().trim().max(BIO_MAX_LENGTH);

const hobbiesSchema = z
  .array(z.string())
  .refine((hobbies) => new Set(hobbies).size === hobbies.length)
  .refine((hobbies): hobbies is TagSlug[] => hobbies.every((slug) => HOBBY_TAG_SLUGS.some((s) => s === slug)));

/** Validates an untrusted profile payload against the rules of the API. Never throws. */
export function parseProfile(input: unknown): ParseProfileResult {
  // A non-object body is treated as empty, so every field reports its own error.
  const candidate: { name?: unknown; bio?: unknown; hobbies?: unknown } =
    typeof input === "object" && input !== null && !Array.isArray(input) ? input : {};

  const name = parseDisplayName(candidate.name);
  const bio = bioSchema.safeParse(candidate.bio);
  const hobbies = hobbiesSchema.safeParse(candidate.hobbies);

  if (name.ok && bio.success && hobbies.success) {
    const chosen = new Set<TagSlug>(hobbies.data);
    return {
      ok: true,
      command: {
        name: name.name,
        bio: bio.data === "" ? null : bio.data,
        // Always in the order of the tag list, however they were clicked.
        hobbies: HOBBY_TAG_SLUGS.filter((slug) => chosen.has(slug)),
      },
    };
  }

  const errors: ProfileErrors = {};
  if (!name.ok) errors.name = name.error;
  if (!bio.success) errors.bio = BIO_MESSAGE;
  if (!hobbies.success) errors.hobbies = HOBBIES_MESSAGE;
  return { ok: false, errors };
}
