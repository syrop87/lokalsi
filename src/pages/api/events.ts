import type { APIRoute } from "astro";

import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import { parseCreateEvent } from "@/lib/event-schema";
import { createEvent } from "@/lib/services/events";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const SAVE_FAILED_MESSAGE = "Nie udało się zapisać wydarzenia. Spróbuj ponownie.";
const INVALID_BODY_MESSAGE = "Nieprawidłowe dane formularza.";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const POST: APIRoute = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json({ errors: { body: INVALID_BODY_MESSAGE } }, 400);
  }

  const parsed = parseCreateEvent(body, new Date());
  if (!parsed.ok) {
    return json({ errors: parsed.errors }, 400);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ message: SUPABASE_NOT_CONFIGURED_MESSAGE }, 503);
  }

  try {
    const event = await createEvent(supabase, parsed.command);
    return json(event, 201);
  } catch (error) {
    // The user sees a generic message; the cause must still reach the Worker logs.
    // eslint-disable-next-line no-console
    console.error("createEvent failed", error);
    return json({ message: SAVE_FAILED_MESSAGE }, 500);
  }
};
