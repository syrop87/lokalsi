import type { SupabaseClient } from "@supabase/supabase-js";
import type { APIContext, APIRoute } from "astro";
import { z } from "zod";

import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/auth-errors";
import {
  AuthorCannotLeaveError,
  EventNotFoundError,
  getParticipation,
  joinEvent,
  leaveEvent,
  ParticipationClosedError,
} from "@/lib/services/participants";
import { createClient } from "@/lib/supabase";
import type { ParticipationDTO } from "@/types";

export const prerender = false;

const NOT_FOUND_MESSAGE = "Nie znaleziono wydarzenia.";
const CLOSED_MESSAGE = "Zapisy na to wydarzenie są już zamknięte.";
const AUTHOR_CANNOT_LEAVE_MESSAGE = "Autor nie może wypisać się z własnego wydarzenia.";
const FAILED_MESSAGE = "Nie udało się zapisać. Spróbuj ponownie.";

const eventIdSchema = z.uuid();

type ParticipationAction = (
  supabase: SupabaseClient,
  eventId: string,
  viewerId: string,
  now: Date,
) => Promise<ParticipationDTO>;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Shared by GET (read), POST (join) and DELETE (leave): every method answers with the fresh ParticipationDTO. */
async function handle(context: APIContext, action: ParticipationAction, label: string): Promise<Response> {
  const parsedId = eventIdSchema.safeParse(context.params.id);
  if (!parsedId.success) {
    return json({ message: NOT_FOUND_MESSAGE }, 404);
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
    return json(await action(supabase, parsedId.data, user.id, new Date()), 200);
  } catch (error) {
    if (error instanceof EventNotFoundError) return json({ message: NOT_FOUND_MESSAGE }, 404);
    if (error instanceof ParticipationClosedError) return json({ message: CLOSED_MESSAGE }, 409);
    if (error instanceof AuthorCannotLeaveError) return json({ message: AUTHOR_CANNOT_LEAVE_MESSAGE }, 409);
    // The user sees a generic message; the cause must still reach the Worker logs.
    // eslint-disable-next-line no-console
    console.error(`${label} failed`, error);
    return json({ message: FAILED_MESSAGE }, 500);
  }
}

export const GET: APIRoute = (context) => handle(context, getParticipation, "getParticipation");
export const POST: APIRoute = (context) => handle(context, joinEvent, "joinEvent");
export const DELETE: APIRoute = (context) => handle(context, leaveEvent, "leaveEvent");
