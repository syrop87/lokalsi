import { describe, it, expect } from "vitest";

import { parseCreateEvent } from "@/lib/event-schema";

const NOW = new Date("2026-12-04T12:00:00Z");

function valid(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "  Wspólne bieganie  ",
    description: "  Spokojne 5 km wokół parku.  ",
    startsAt: "2026-12-10T17:00:00.000Z",
    lat: 52.19,
    lng: 20.93,
    tags: ["bieganie", "joga"],
    ...overrides,
  };
}

// Tests assert which error keys are present, never the wording of the Polish messages (test-plan §7).
function errorKeys(input: unknown): string[] {
  const result = parseCreateEvent(input, NOW);
  return result.ok ? [] : Object.keys(result.errors).sort();
}

describe("parseCreateEvent", () => {
  it("accepts a valid event, trimming title and description and keeping the rest unchanged", () => {
    expect(parseCreateEvent(valid(), NOW)).toEqual({
      ok: true,
      command: {
        title: "Wspólne bieganie",
        description: "Spokojne 5 km wokół parku.",
        startsAt: "2026-12-10T17:00:00.000Z",
        lat: 52.19,
        lng: 20.93,
        tags: ["bieganie", "joga"],
      },
    });
  });

  it("accepts a title of 80 characters and rejects 81 or whitespace only", () => {
    expect(errorKeys(valid({ title: "a".repeat(80) }))).toEqual([]);
    expect(errorKeys(valid({ title: "a".repeat(81) }))).toEqual(["title"]);
    expect(errorKeys(valid({ title: "   " }))).toEqual(["title"]);
  });

  it("rejects an empty description or one of 1001 characters", () => {
    expect(errorKeys(valid({ description: "" }))).toEqual(["description"]);
    expect(errorKeys(valid({ description: "a".repeat(1001) }))).toEqual(["description"]);
  });

  it("requires startsAt strictly after now, with an explicit offset", () => {
    expect(errorKeys(valid({ startsAt: "2026-12-04T12:00:00.000Z" }))).toEqual(["startsAt"]);
    expect(errorKeys(valid({ startsAt: "2026-12-04T12:00:01.000Z" }))).toEqual([]);
    expect(errorKeys(valid({ startsAt: "2026-12-10T18:00" }))).toEqual(["startsAt"]);
  });

  it("reports location for coordinates outside Włochy or not numbers", () => {
    expect(errorKeys(valid({ lat: 50.06, lng: 19.94 }))).toEqual(["location"]);
    expect(errorKeys(valid({ lat: Number.NaN }))).toEqual(["location"]);
    expect(errorKeys(valid({ lng: "20.93" }))).toEqual(["location"]);
  });

  it("rejects empty, duplicated or unknown tags", () => {
    expect(errorKeys(valid({ tags: [] }))).toEqual(["tags"]);
    expect(errorKeys(valid({ tags: ["bieganie", "bieganie"] }))).toEqual(["tags"]);
    expect(errorKeys(valid({ tags: ["curling"] }))).toEqual(["tags"]);
  });

  it("returns ok: false without throwing for non-object input", () => {
    expect(parseCreateEvent(null, NOW).ok).toBe(false);
    expect(parseCreateEvent("x", NOW).ok).toBe(false);
  });
});
