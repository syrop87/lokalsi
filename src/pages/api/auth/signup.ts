import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { polishAuthError, INVALID_SIGNUP_FORM_MESSAGE, SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import { readSignUp } from "@/lib/auth-form";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const fields = await readSignUp(context.request);
  if (!fields) {
    return context.redirect(`/auth/signup?error=${encodeURIComponent(INVALID_SIGNUP_FORM_MESSAGE)}`);
  }
  const { email, password, displayName } = fields;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signup?error=${encodeURIComponent(SUPABASE_NOT_CONFIGURED_MESSAGE)}`);
  }
  // The handle_new_user trigger copies display_name from the user metadata into profiles.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } },
  });

  if (error) {
    return context.redirect(`/auth/signup?error=${encodeURIComponent(polishAuthError(error, "signup"))}`);
  }

  // Signed in already: offer the profile once. No session means the email must be confirmed first.
  return context.redirect(data.session ? "/profil?start=1" : "/auth/confirm-email");
};
