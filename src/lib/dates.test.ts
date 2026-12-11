import { afterEach, describe, it, expect } from "vitest";

import { formatEventDate, isPastEvent, warsawLocalToIso } from "@/lib/dates";

// Every expected value below is hand-derived from the calendar, never from the code under test:
// CET = UTC+1, CEST = UTC+2; 2026 DST changes in Poland:
//   29 Mar 2026 02:00 CET → 03:00 CEST (spring gap), 25 Oct 2026 03:00 CEST → 02:00 CET (autumn overlap).
const CASES: [input: string, expected: string, why: string][] = [
  ["2026-12-10T18:00", "2026-12-10T17:00:00.000Z", "winter, CET"],
  ["2026-07-10T18:00", "2026-07-10T16:00:00.000Z", "summer, CEST"],
  ["2027-01-01T00:30", "2026-12-31T23:30:00.000Z", "UTC date is the previous day and year"],
  ["2026-03-29T01:59", "2026-03-29T00:59:00.000Z", "last CET minute before the spring change"],
  ["2026-03-29T02:30", "2026-03-29T01:30:00.000Z", "does not exist; moved forward to 03:30 CEST"],
  ["2026-03-29T03:00", "2026-03-29T01:00:00.000Z", "first CEST minute"],
  ["2026-10-25T02:30", "2026-10-25T00:30:00.000Z", "happens twice; the first (CEST) wins"],
  ["2026-10-25T03:00", "2026-10-25T02:00:00.000Z", "after the autumn change, CET"],
];

const MALFORMED = ["2026-13-01T10:00", "", "jutro"];

describe("warsawLocalToIso", () => {
  it.each(CASES)("reads %s as Warsaw time → %s (%s)", (input, expected) => {
    expect(warsawLocalToIso(input)).toBe(expected);
  });

  it.each(MALFORMED)("returns null for malformed input %j", (input) => {
    expect(warsawLocalToIso(input)).toBeNull();
  });

  describe("when the process time zone is not Warsaw", () => {
    const originalTz = process.env.TZ;

    afterEach(() => {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    it("gives the same results, ignoring the device's zone", () => {
      process.env.TZ = "America/New_York";
      // Guard: the zone switch really took effect (New York is UTC-5 in January).
      expect(new Date(Date.UTC(2026, 0, 15, 12)).getTimezoneOffset()).toBe(300);

      for (const [input, expected] of CASES) {
        expect(warsawLocalToIso(input), input).toBe(expected);
      }
    });
  });
});

describe("formatEventDate", () => {
  it("shows the Warsaw day and time in winter", () => {
    const text = formatEventDate("2026-12-10T17:00:00Z");
    expect(text).toContain("10");
    expect(text).toContain("18:00");
    // 10 Dec 2026 is a Thursday (1 Jan 2026 is a Thursday; 343 days later = 49 weeks).
    expect(text).toMatch(/^czw\./);
  });

  it("shows the Warsaw time on the spring DST day", () => {
    const text = formatEventDate("2026-03-29T01:30:00Z");
    expect(text).toContain("29");
    expect(text).toContain("03:30");
  });

  it("shows the next Warsaw day when the UTC date is still the previous one", () => {
    const text = formatEventDate("2026-12-31T23:30:00Z");
    expect(text).toContain("1");
    expect(text).toContain("2027");
    expect(text).toContain("00:30");
  });
});

// "Past" = starts before today's 00:00 in Warsaw: the exact complement of the upcoming_events view.
// Warsaw midnight by hand: winter CET 00:00 = 23:00Z the day before; summer CEST 00:00 = 22:00Z.
describe("isPastEvent", () => {
  const PAST_CASES: [now: string, startsAt: string, past: boolean, why: string][] = [
    ["2026-12-11T10:00:00Z", "2026-12-10T22:59:00Z", true, "winter: 23:59 Warsaw yesterday"],
    ["2026-12-11T10:00:00Z", "2026-12-10T23:00:00Z", false, "winter: 00:00 Warsaw today"],
    ["2026-12-11T10:00:00Z", "2026-12-11T08:00:00Z", false, "earlier today is not past"],
    ["2026-07-01T10:00:00Z", "2026-06-30T21:59:00Z", true, "summer: 23:59 Warsaw yesterday"],
    ["2026-07-01T10:00:00Z", "2026-06-30T22:00:00Z", false, "summer: 00:00 Warsaw today"],
    ["2026-12-10T23:30:00Z", "2026-12-10T22:00:00Z", true, "already 11 Dec in Warsaw, still 10 Dec in UTC"],
    ["2026-12-10T22:30:00Z", "2026-12-10T22:00:00Z", false, "still 10 Dec in Warsaw (23:30)"],
  ];

  it.each(PAST_CASES)("at %s, an event at %s is past: %s (%s)", (now, startsAt, past) => {
    expect(isPastEvent(startsAt, new Date(now))).toBe(past);
  });
});
