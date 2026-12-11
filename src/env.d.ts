declare namespace App {
  interface Locals {
    user: import("@supabase/supabase-js").User | null;
    /** The signed-in user's own display name; null when unset, unknown (lookup failed) or on public paths. */
    displayName: string | null;
  }
}
