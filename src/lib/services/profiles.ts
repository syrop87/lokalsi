import type { SupabaseClient } from "@supabase/supabase-js";

import type { ProfileDTO, TagSlug, UpdateProfileCommand } from "@/types";

interface ProfileRow {
  id: string;
  display_name: string | null;
  bio: string | null;
  hobbies: TagSlug[];
}

const PROFILE_COLUMNS = "id, display_name, bio, hobbies";

function toProfileDTO(row: ProfileRow): ProfileDTO {
  return { userId: row.id, name: row.display_name, bio: row.bio, hobbies: row.hobbies };
}

/** The user's own display name, or null when it is unset or the profile row is missing. */
export async function getOwnDisplayName(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle<{ display_name: string | null }>();
  if (error) throw error;
  return data?.display_name ?? null;
}

/**
 * Sets the user's own display name (already validated with parseDisplayName). RLS and the
 * column-level grant allow only `display_name` on the own row; throws when no row was updated.
 */
export async function updateDisplayName(supabase: SupabaseClient, userId: string, name: string): Promise<void> {
  const { data, error } = await supabase.from("profiles").update({ display_name: name }).eq("id", userId).select("id");
  if (error) throw error;
  if (data.length === 0) throw new Error(`updateDisplayName: no profile row updated for user ${userId}`);
}

/** Any user's profile, or null when there is none with that id. */
export async function getProfile(supabase: SupabaseClient, userId: string): Promise<ProfileDTO | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  return data ? toProfileDTO(data) : null;
}

/**
 * Saves the user's own name, self-description and hobbies together (already validated with parseProfile)
 * and returns the stored profile. RLS filters silently, so it throws when no row was updated.
 */
export async function updateProfile(
  supabase: SupabaseClient,
  userId: string,
  command: UpdateProfileCommand,
): Promise<ProfileDTO> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: command.name, bio: command.bio, hobbies: command.hobbies })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .maybeSingle<ProfileRow>();
  if (error) throw error;
  if (!data) throw new Error(`updateProfile: no profile row updated for user ${userId}`);
  return toProfileDTO(data);
}
