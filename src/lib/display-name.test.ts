import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect } from "vitest";

import { DISPLAY_NAME_MAX, parseDisplayName } from "@/lib/display-name";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

describe("parseDisplayName", () => {
  it.each([
    ["  Ania  ", "Ania"],
    ["Jan Kowalski", "Jan Kowalski"],
    ["x".repeat(40), "x".repeat(40)],
    ["Zośka-Łucja", "Zośka-Łucja"],
  ])("accepts %j as %j", (input, expected) => {
    expect(parseDisplayName(input)).toEqual({ ok: true, name: expected });
  });

  it.each([
    ["a 41-character name", "x".repeat(41)],
    ["an email address", "ania@example.com"],
    ["a lone @", "@"],
    ["an empty string", ""],
    ["whitespace only", "   "],
    ["null", null],
    ["a number", 42],
  ])("rejects %s with a Polish message", (_label, input) => {
    const result = parseDisplayName(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
  });
});

describe("DISPLAY_NAME_MAX", () => {
  // Same rule in three places: zod here, the profiles check constraint and the signup trigger.
  it("matches every length bound in the event_authors migration", () => {
    const file = readdirSync(MIGRATIONS_DIR).find((name) => name.endsWith("_event_authors.sql"));
    if (!file) throw new Error("no *_event_authors.sql migration found");
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    const bounds = [...sql.matchAll(/between 1 and (\d+)/g)].map((m) => Number(m[1]));
    expect(bounds.length).toBeGreaterThanOrEqual(2); // check constraint + trigger
    expect(bounds.every((max) => max === DISPLAY_NAME_MAX)).toBe(true);
  });
});
