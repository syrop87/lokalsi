import type { ParticipationDTO, ParticipationState } from "@/types";

/** Shown when the server gives no message of its own (e.g. a 500 without a body). */
export const PARTICIPATION_FAILED_MESSAGE = "Nie udało się zapisać. Spróbuj ponownie.";
export const SESSION_EXPIRED_MESSAGE = "Sesja wygasła. Zaloguj się ponownie.";
export const NETWORK_ERROR_MESSAGE = "Brak połączenia z serwerem. Spróbuj ponownie.";

const STATES: readonly ParticipationState[] = ["author", "closed", "can-join", "can-leave"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isParticipant(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.userId === "string" &&
    (value.name === null || typeof value.name === "string") &&
    typeof value.isAuthor === "boolean" &&
    typeof value.joinedAt === "string"
  );
}

/** Whether a response body is a ParticipationDTO, as GET/POST/DELETE /api/events/[id]/participants answer with 200. */
export function isParticipationDTO(body: unknown): body is ParticipationDTO {
  return (
    isRecord(body) &&
    Array.isArray(body.participants) &&
    body.participants.every(isParticipant) &&
    typeof body.joined === "boolean" &&
    typeof body.state === "string" &&
    (STATES as readonly string[]).includes(body.state)
  );
}

/**
 * The Polish line to show after a failed join or leave: an expired session gets its own hint, otherwise the
 * server's message (404 / 409 / 500 all carry one), otherwise a generic fallback.
 */
export function participationErrorMessage(status: number, body: unknown): string {
  if (status === 401) return SESSION_EXPIRED_MESSAGE;
  if (isRecord(body) && typeof body.message === "string" && body.message.length > 0) return body.message;
  return PARTICIPATION_FAILED_MESSAGE;
}
