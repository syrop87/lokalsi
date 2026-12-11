import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { polishAuthError, INVALID_FORM_MESSAGE, SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import { readSignIn } from "@/lib/auth-form";

export const prerender = false;

/** Back to the sign-in page with an error, keeping where the user was going. */
function signinError(message: string, next: string): string {
  const params = new URLSearchParams({ error: message });
  if (next !== "/") params.set("next", next);
  return `/auth/signin?${params.toString()}`;
}

export const POST: APIRoute = async (context) => {
  const { credentials, next } = await readSignIn(context.request);
  if (!credentials) {
    return context.redirect(signinError(INVALID_FORM_MESSAGE, next));
  }
  const { email, password } = credentials;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(signinError(SUPABASE_NOT_CONFIGURED_MESSAGE, next));
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return context.redirect(signinError(polishAuthError(error, "signin"), next));
  }

  // `next` is already guarded by safeNextPath (same-site page path, "/" by default).
  return context.redirect(next);
};
