import type { SupabaseClient } from "@supabase/supabase-js";

import type { TagSlug } from "@/lib/tags";
import type { CreateEventCommand, EventDTO } from "@/types";

interface EventRow {
  id: string;
  author_id: string;
  title: string;
  description: string;
  starts_at: string;
  lat: number;
  lng: number;
  tags: string[];
  author_name: string | null;
  participant_count: number;
}

// Read from events_with_author / upcoming_events: the creator's name only, never other profile or auth data.
const EVENT_COLUMNS = "id, author_id, title, description, starts_at, lat, lng, tags, author_name, participant_count";

function toEventDTO(row: EventRow): EventDTO {
  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    description: row.description,
    // Postgres returns "2026-12-10 17:00:00+00"-style text; normalise to an ISO string.
    startsAt: new Date(row.starts_at).toISOString(),
    lat: row.lat,
    lng: row.lng,
    // The table's check constraint only admits known slugs.
    tags: row.tags as TagSlug[],
    authorName: row.author_name,
    participantCount: row.participant_count,
  };
}

/** Upcoming events (Warsaw calendar day today or later), soonest first. */
export async function listUpcomingEvents(supabase: SupabaseClient): Promise<EventDTO[]> {
  const { data, error } = await supabase
    .from("upcoming_events")
    .select(EVENT_COLUMNS)
    .order("starts_at", { ascending: true })
    .overrideTypes<EventRow[], { merge: false }>();
  if (error) throw error;
  return data.map(toEventDTO);
}

/** One event of any date (past ones included), with its creator's name; null when it does not exist. */
export async function getEventById(supabase: SupabaseClient, id: string): Promise<EventDTO | null> {
  const { data, error } = await supabase
    .from("events_with_author")
    .select(EVENT_COLUMNS)
    .eq("id", id)
    .maybeSingle<EventRow>();
  if (error) throw error;
  return data ? toEventDTO(data) : null;
}

/**
 * Inserts an event as the signed-in user (`author_id` is filled by the database default), then reads it
 * back through events_with_author so the result carries the creator's name.
 */
export async function createEvent(supabase: SupabaseClient, command: CreateEventCommand): Promise<EventDTO> {
  const { data, error } = await supabase
    .from("events")
    .insert({
      title: command.title,
      description: command.description,
      starts_at: command.startsAt,
      lat: command.lat,
      lng: command.lng,
      tags: command.tags,
    })
    .select("id")
    .single<{ id: string }>();
  if (error) throw error;
  const event = await getEventById(supabase, data.id);
  // The row was just inserted by this user, so it must be readable; anything else is a server fault.
  if (!event) throw new Error(`created event ${data.id} could not be read back`);
  return event;
}
