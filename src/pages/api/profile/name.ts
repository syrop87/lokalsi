import type { APIRoute } from "astro";

import { NAME_PAGE } from "@/lib/access";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import { parseDisplayName } from "@/lib/display-name";
import { safeNextPath } from "@/lib/redirect";
import { updateDisplayName } from "@/lib/services/profiles";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const SAVE_FAILED_MESSAGE = "Nie udało się zapisać imienia. Spróbuj ponownie.";

/** Back to the name page with an error, keeping where the user was going. */
function namePageError(message: string, next: string): string {
  const params = new URLSearchParams({ error: message });
  if (next !== "/") params.set("next", next);
  return `${NAME_PAGE}?${params.toString()}`;
}

export const POST: APIRoute = async (context) => {
  let form: FormData | null = null;
  try {
    form = await context.request.formData();
  } catch {
    // not a form body: treated as an empty name below
  }
  const next = safeNextPath(form?.get("next"));

  const parsed = parseDisplayName(form?.get("display_name"));
  if (!parsed.ok) {
    return context.redirect(namePageError(parsed.error, next));
  }

  // The middleware lets only signed-in users reach this route; this guards the types.
  const { user } = context.locals;
  if (!user) {
    return new Response(null, { status: 401 });
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(namePageError(SUPABASE_NOT_CONFIGURED_MESSAGE, next));
  }

  try {
    await updateDisplayName(supabase, user.id, parsed.name);
  } catch (error) {
    // The user sees a generic message; the cause must still reach the Worker logs.
    // eslint-disable-next-line no-console
    console.error("updateDisplayName failed", error);
    return context.redirect(namePageError(SAVE_FAILED_MESSAGE, next));
  }

  return context.redirect(next);
};
