import type { APIRoute } from "astro";

import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import { parseProfile } from "@/lib/profile-schema";
import { updateProfile } from "@/lib/services/profiles";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const SAVE_FAILED_MESSAGE = "Nie udało się zapisać profilu. Spróbuj ponownie.";
const INVALID_BODY_MESSAGE = "Nieprawidłowe dane formularza.";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Saves the signed-in user's own profile; answers with the stored ProfileDTO. */
export const PUT: APIRoute = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json({ errors: { body: INVALID_BODY_MESSAGE } }, 400);
  }

  const parsed = parseProfile(body);
  if (!parsed.ok) {
    return json({ errors: parsed.errors }, 400);
  }

  // The middleware lets only signed-in, named users reach this route; this guards the types.
  const { user } = context.locals;
  if (!user) {
    return new Response(null, { status: 401 });
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ message: SUPABASE_NOT_CONFIGURED_MESSAGE }, 503);
  }

  try {
    return json(await updateProfile(supabase, user.id, parsed.command), 200);
  } catch (error) {
    // The user sees a generic message; the cause must still reach the Worker logs.
    // eslint-disable-next-line no-console
    console.error("updateProfile failed", error);
    return json({ message: SAVE_FAILED_MESSAGE }, 500);
  }
};
