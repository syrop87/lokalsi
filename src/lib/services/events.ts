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
}

const EVENT_COLUMNS = "id, author_id, title, description, starts_at, lat, lng, tags";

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

/** Inserts an event as the signed-in user; `author_id` is filled by the database default. */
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
    .select(EVENT_COLUMNS)
    .single<EventRow>();
  if (error) throw error;
  return toEventDTO(data);
}
