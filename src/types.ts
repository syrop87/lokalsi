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
  /** How many people take part, the author included. */
  participantCount: number;
}

/** One person on an event's participant list. Never their email. */
export interface ParticipantDTO {
  userId: string;
  /** Their display name; null when they have not set one. */
  name: string | null;
  isAuthor: boolean;
  /** When they joined, as an ISO 8601 string. */
  joinedAt: string;
}

/** What the viewer may do about an event: author (never leaves), closed (started), or join / leave. */
export type ParticipationState = "author" | "closed" | "can-join" | "can-leave";

/** An event's participants as one viewer sees them. */
export interface ParticipationDTO {
  /** Author first, then in the order they joined. */
  participants: ParticipantDTO[];
  /** Whether the viewer is on the list. */
  joined: boolean;
  state: ParticipationState;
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

/** A user's profile as any logged-in user may see it. Never their email. */
export interface ProfileDTO {
  userId: string;
  /** Their display name; null when they have not set one. */
  name: string | null;
  /** Their self-description; null when they have not written one. */
  bio: string | null;
  hobbies: TagSlug[];
}

/** A validated request to change the viewer's own profile; the user comes from the session. */
export interface UpdateProfileCommand {
  name: string;
  /** Null clears the self-description. */
  bio: string | null;
  hobbies: TagSlug[];
}
