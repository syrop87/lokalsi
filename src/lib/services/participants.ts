import type { SupabaseClient } from "@supabase/supabase-js";

import { participationState, sortParticipants } from "@/lib/participation";
import type { ParticipantDTO, ParticipationDTO } from "@/types";

/** The event does not exist (or the viewer cannot see it). */
export class EventNotFoundError extends Error {
  constructor(eventId: string) {
    super(`event ${eventId} not found`);
    this.name = "EventNotFoundError";
  }
}

/** The event has started: nobody joins or leaves any more. */
export class ParticipationClosedError extends Error {
  constructor(eventId: string) {
    super(`participation in event ${eventId} is closed`);
    this.name = "ParticipationClosedError";
  }
}

/** The author is always a participant of their own event. */
export class AuthorCannotLeaveError extends Error {
  constructor(eventId: string) {
    super(`the author cannot leave event ${eventId}`);
    this.name = "AuthorCannotLeaveError";
  }
}

interface EventRuleRow {
  id: string;
  author_id: string;
  starts_at: string;
}

interface ParticipantRow {
  user_id: string;
  display_name: string | null;
  is_author: boolean;
  joined_at: string;
}

// From event_participants_with_name: the participant's display name only, never other profile or auth data.
const PARTICIPANT_COLUMNS = "user_id, display_name, is_author, joined_at";

/** Postgres error codes PostgREST passes through. */
const UNIQUE_VIOLATION = "23505";
const INSUFFICIENT_PRIVILEGE = "42501";

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}

async function loadEvent(supabase: SupabaseClient, eventId: string): Promise<{ authorId: string; startsAt: string }> {
  const { data, error } = await supabase
    .from("events")
    .select("id, author_id, starts_at")
    .eq("id", eventId)
    .maybeSingle<EventRuleRow>();
  if (error) throw error;
  if (!data) throw new EventNotFoundError(eventId);
  return { authorId: data.author_id, startsAt: data.starts_at };
}

async function listParticipants(supabase: SupabaseClient, eventId: string): Promise<ParticipantDTO[]> {
  const { data, error } = await supabase
    .from("event_participants_with_name")
    .select(PARTICIPANT_COLUMNS)
    .eq("event_id", eventId)
    .overrideTypes<ParticipantRow[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => ({
    userId: row.user_id,
    name: row.display_name,
    isAuthor: row.is_author,
    // Postgres returns "2026-12-10 17:00:00+00"-style text; normalise to an ISO string.
    joinedAt: new Date(row.joined_at).toISOString(),
  }));
}

async function readParticipation(
  supabase: SupabaseClient,
  eventId: string,
  event: { authorId: string; startsAt: string },
  viewerId: string,
  now: Date,
): Promise<ParticipationDTO> {
  const participants = sortParticipants(await listParticipants(supabase, eventId));
  const joined = participants.some((p) => p.userId === viewerId);
  return { participants, joined, state: participationState(event, viewerId, joined, now) };
}

/** The event's participants as the viewer sees them; throws EventNotFoundError for an unknown event. */
export async function getParticipation(
  supabase: SupabaseClient,
  eventId: string,
  viewerId: string,
  now: Date,
): Promise<ParticipationDTO> {
  const event = await loadEvent(supabase, eventId);
  return readParticipation(supabase, eventId, event, viewerId, now);
}

/**
 * Adds the viewer to the event (`user_id` comes from the database default). Joining twice changes
 * nothing; the author is already on the list. Ends by re-reading the list and checking the viewer is on it:
 * RLS rejects silently, so the write's own answer is never trusted alone.
 */
export async function joinEvent(
  supabase: SupabaseClient,
  eventId: string,
  viewerId: string,
  now: Date,
): Promise<ParticipationDTO> {
  const event = await loadEvent(supabase, eventId);
  const before = participationState(event, viewerId, false, now);
  if (before === "closed") throw new ParticipationClosedError(eventId);

  if (before !== "author") {
    const { error } = await supabase.from("event_participants").insert({ event_id: eventId });
    if (error && errorCode(error) !== UNIQUE_VIOLATION) {
      // The policy rejects a join once the event starts; it may have started since the check above.
      if (
        errorCode(error) === INSUFFICIENT_PRIVILEGE &&
        participationState(event, viewerId, false, new Date()) === "closed"
      ) {
        throw new ParticipationClosedError(eventId);
      }
      throw error;
    }
  }

  const result = await readParticipation(supabase, eventId, event, viewerId, now);
  if (!result.joined) throw new Error(`joinEvent: user ${viewerId} is not listed on event ${eventId} after joining`);
  return result;
}

/**
 * Removes the viewer from the event. Leaving when not on the list changes nothing. Ends by re-reading the
 * list and checking the viewer is gone: a delete blocked by RLS removes 0 rows without an error.
 */
export async function leaveEvent(
  supabase: SupabaseClient,
  eventId: string,
  viewerId: string,
  now: Date,
): Promise<ParticipationDTO> {
  const event = await loadEvent(supabase, eventId);
  const before = participationState(event, viewerId, true, now);
  if (before === "author") throw new AuthorCannotLeaveError(eventId);
  if (before === "closed") throw new ParticipationClosedError(eventId);

  const { error } = await supabase.from("event_participants").delete().eq("event_id", eventId).eq("user_id", viewerId);
  if (error) throw error;

  const result = await readParticipation(supabase, eventId, event, viewerId, now);
  if (result.joined) {
    // The policy keeps the row once the event starts; it may have started since the check above.
    if (participationState(event, viewerId, true, new Date()) === "closed") throw new ParticipationClosedError(eventId);
    throw new Error(`leaveEvent: user ${viewerId} is still listed on event ${eventId} after leaving`);
  }
  return result;
}
