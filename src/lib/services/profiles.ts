import type { SupabaseClient } from "@supabase/supabase-js";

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
