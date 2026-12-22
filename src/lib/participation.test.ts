import { describe, it, expect } from "vitest";

import { participantCountLabel, participationState, sortParticipants } from "@/lib/participation";
import type { ParticipantDTO } from "@/types";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const AUTHOR = "00000000-0000-4000-8000-0000000000aa";
const VIEWER = "00000000-0000-4000-8000-0000000000bb";

const at = (iso: string) => ({ authorId: AUTHOR, startsAt: iso });
const STARTS_NOW = at("2026-12-20T10:00:00.000Z");
const STARTS_IN_1S = at("2026-12-20T10:00:01.000Z");
const STARTED_1S_AGO = at("2026-12-20T09:59:59.000Z");

describe("participationState", () => {
  it("is closed when the event starts exactly now", () => {
    expect(participationState(STARTS_NOW, VIEWER, false, NOW)).toBe("closed");
    expect(participationState(STARTS_NOW, VIEWER, true, NOW)).toBe("closed");
  });

  it("is closed once the event has started, joined or not", () => {
    expect(participationState(STARTED_1S_AGO, VIEWER, false, NOW)).toBe("closed");
    expect(participationState(STARTED_1S_AGO, VIEWER, true, NOW)).toBe("closed");
  });

  it("lets a viewer who has not joined join 1 s before the start", () => {
    expect(participationState(STARTS_IN_1S, VIEWER, false, NOW)).toBe("can-join");
  });

  it("lets a joined viewer leave 1 s before the start", () => {
    expect(participationState(STARTS_IN_1S, VIEWER, true, NOW)).toBe("can-leave");
  });

  it("gives the author the author state, before and after the start", () => {
    expect(participationState(STARTS_IN_1S, AUTHOR, true, NOW)).toBe("author");
    expect(participationState(STARTS_NOW, AUTHOR, true, NOW)).toBe("author");
    expect(participationState(STARTED_1S_AGO, AUTHOR, true, NOW)).toBe("author");
  });
});

function participant(userId: string, joinedAt: string, isAuthor = false): ParticipantDTO {
  return { userId, name: null, isAuthor, joinedAt };
}

describe("sortParticipants", () => {
  it("puts the author first even when they joined last, then the others by join time", () => {
    const list = [
      participant("u-3", "2026-12-18T12:00:00.000Z"),
      participant("u-author", "2026-12-19T08:00:00.000Z", true),
      participant("u-1", "2026-12-18T09:00:00.000Z"),
    ];
    expect(sortParticipants(list).map((p) => p.userId)).toEqual(["u-author", "u-1", "u-3"]);
  });

  it("breaks a join-time tie by user id", () => {
    const list = [
      participant("u-b", "2026-12-18T09:00:00.000Z"),
      participant("u-a", "2026-12-18T09:00:00.000Z"),
      participant("u-author", "2026-12-18T09:00:00.000Z", true),
    ];
    expect(sortParticipants(list).map((p) => p.userId)).toEqual(["u-author", "u-a", "u-b"]);
  });

  it("compares join times as instants, not as text", () => {
    // Same instant written with different offsets would sort wrongly as strings.
    const list = [participant("u-late", "2026-12-18T10:30:00+01:00"), participant("u-early", "2026-12-18T09:15:00Z")];
    expect(sortParticipants(list).map((p) => p.userId)).toEqual(["u-early", "u-late"]);
  });

  it("does not change the list it was given", () => {
    const list = [participant("u-2", "2026-12-18T10:00:00.000Z"), participant("u-1", "2026-12-18T09:00:00.000Z")];
    const copy = [...list];
    sortParticipants(list);
    expect(list).toEqual(copy);
  });
});

// Polish plural of "uczestnik": 1 → singular; last digit 2–4 except 12–14 → "uczestnicy"; else "uczestników".
const LABELS: [n: number, expected: string][] = [
  [0, "0 uczestników"],
  [1, "1 uczestnik"],
  [2, "2 uczestnicy"],
  [3, "3 uczestnicy"],
  [4, "4 uczestnicy"],
  [5, "5 uczestników"],
  [11, "11 uczestników"],
  [12, "12 uczestników"],
  [13, "13 uczestników"],
  [14, "14 uczestników"],
  [21, "21 uczestników"],
  [22, "22 uczestnicy"],
  [25, "25 uczestników"],
  [34, "34 uczestnicy"],
  [112, "112 uczestników"],
  [122, "122 uczestnicy"],
];

describe("participantCountLabel", () => {
  it.each(LABELS)("%i → %s", (n, expected) => {
    expect(participantCountLabel(n)).toBe(expected);
  });
});
