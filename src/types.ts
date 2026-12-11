import type { TagSlug } from "@/lib/tags";

export type { TagSlug };

/** An event as the API returns it and the map renders it. */
export interface EventDTO {
  id: string;
  authorId: string;
  title: string;
  description: string;
  /** Exact moment, as an ISO 8601 string. */
  startsAt: string;
  lat: number;
  lng: number;
  tags: TagSlug[];
  /** The creator's display name; null when they have not set one. Never their email. */
  authorName: string | null;
}

/** A validated request to create an event; the author comes from the session. */
export interface CreateEventCommand {
  title: string;
  description: string;
  /** Exact moment, as an ISO 8601 string with an offset. */
  startsAt: string;
  lat: number;
  lng: number;
  tags: TagSlug[];
}
