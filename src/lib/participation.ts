import type { ParticipantDTO, ParticipationState } from "@/types";

/**
 * What the viewer may do about an event at `now`. The author never leaves (FR-009), so "author" wins
 * over everything; otherwise nobody joins or leaves once the event has started (`startsAt <= now`).
 * The database enforces the same rules (supabase/migrations/*_event_participants.sql).
 */
export function participationState(
  event: { authorId: string; startsAt: string },
  viewerId: string,
  joined: boolean,
  now: Date,
): ParticipationState {
  if (event.authorId === viewerId) return "author";
  if (Date.parse(event.startsAt) <= now.getTime()) return "closed";
  return joined ? "can-leave" : "can-join";
}

/** Author first, then by join time (earliest first), then by user id so equal times keep a stable order. */
export function sortParticipants(list: readonly ParticipantDTO[]): ParticipantDTO[] {
  return [...list].sort((a, b) => {
    if (a.isAuthor !== b.isAuthor) return a.isAuthor ? -1 : 1;
    const byTime = Date.parse(a.joinedAt) - Date.parse(b.joinedAt);
    if (byTime !== 0) return byTime;
    return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
  });
}

/** "1 uczestnik", "2 uczestnicy", "5 uczestników": the Polish plural of the participant count. */
export function participantCountLabel(n: number): string {
  if (n === 1) return "1 uczestnik";
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return `${n} uczestnicy`;
  return `${n} uczestników`;
}
