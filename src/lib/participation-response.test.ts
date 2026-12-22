import { describe, expect, it } from "vitest";

import {
  isParticipationDTO,
  PARTICIPATION_FAILED_MESSAGE,
  participationErrorMessage,
  SESSION_EXPIRED_MESSAGE,
} from "@/lib/participation-response";

const PARTICIPANT = {
  userId: "00000000-0000-4000-8000-0000000000aa",
  name: "Ania",
  isAuthor: true,
  joinedAt: "2026-12-20T08:00:00.000Z",
};
const DTO = {
  participants: [PARTICIPANT, { ...PARTICIPANT, name: null, isAuthor: false }],
  joined: true,
  state: "author",
};

describe("isParticipationDTO", () => {
  it("accepts a well-formed body, nameless participants included", () => {
    expect(isParticipationDTO(DTO)).toBe(true);
  });

  it("accepts an empty list", () => {
    expect(isParticipationDTO({ ...DTO, participants: [] })).toBe(true);
  });

  it.each([
    ["null", null],
    ["an error body", { message: "x" }],
    ["an unknown state", { ...DTO, state: "maybe" }],
    ["a missing joined flag", { participants: [], state: "can-join" }],
    ["participants that are not an array", { ...DTO, participants: {} }],
    ["a participant without userId", { ...DTO, participants: [{ ...PARTICIPANT, userId: undefined }] }],
    ["a participant with a numeric name", { ...DTO, participants: [{ ...PARTICIPANT, name: 1 }] }],
  ])("rejects %s", (_label, body) => {
    expect(isParticipationDTO(body)).toBe(false);
  });
});

describe("participationErrorMessage", () => {
  it("uses the session hint for 401, whatever the body says", () => {
    expect(participationErrorMessage(401, { message: "server text" })).toBe(SESSION_EXPIRED_MESSAGE);
  });

  it.each([404, 409, 500])("passes the server's message through for %i", (status) => {
    expect(participationErrorMessage(status, { message: "server text" })).toBe("server text");
  });

  it.each([
    ["no body", null],
    ["an empty message", { message: "" }],
    ["a non-string message", { message: 3 }],
  ])("falls back to the generic message for %s", (_label, body) => {
    expect(participationErrorMessage(500, body)).toBe(PARTICIPATION_FAILED_MESSAGE);
  });
});
