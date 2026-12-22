import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect } from "vitest";

import { BIO_MAX_LENGTH, parseProfile } from "@/lib/profile-schema";
import { HOBBY_TAG_SLUGS } from "@/lib/tags";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

const VALID = { name: "Ania", bio: "Gram w kosza.", hobbies: ["joga"] };

/** The keys of the reported errors; fails the test when the input was accepted. */
function errorKeys(input: unknown): string[] {
  const result = parseProfile(input);
  if (result.ok) throw new Error("expected the profile to be rejected");
  return Object.keys(result.errors).sort();
}

describe("parseProfile", () => {
  it("accepts a full profile, trimmed, with hobbies in the order of the tag list", () => {
    expect(
      parseProfile({ name: "  Ania ", bio: "  Gram w kosza.\nLubię psy.  ", hobbies: ["rower", "koszykowka", "joga"] }),
    ).toEqual({
      ok: true,
      command: { name: "Ania", bio: "Gram w kosza.\nLubię psy.", hobbies: ["koszykowka", "joga", "rower"] },
    });
  });

  it.each(["", "   ", "\n"])("turns an empty self-description (%j) into null", (bio) => {
    expect(parseProfile({ ...VALID, bio })).toEqual({
      ok: true,
      command: { name: "Ania", bio: null, hobbies: ["joga"] },
    });
  });

  it("accepts no hobbies", () => {
    expect(parseProfile({ ...VALID, hobbies: [] })).toMatchObject({ ok: true, command: { hobbies: [] } });
  });

  it("accepts an email address in the self-description", () => {
    const bio = "Piszcie: ania@example.com";
    expect(parseProfile({ ...VALID, bio })).toMatchObject({ ok: true, command: { bio } });
  });

  it("accepts a 300-character self-description and rejects 301", () => {
    expect(parseProfile({ ...VALID, bio: "x".repeat(300) }).ok).toBe(true);
    expect(errorKeys({ ...VALID, bio: "x".repeat(301) })).toEqual(["bio"]);
  });

  it.each([
    ["an email address as the name", { ...VALID, name: "ania@example.com" }, "name"],
    ["a blank name", { ...VALID, name: "  " }, "name"],
    ["a self-description that is not text", { ...VALID, bio: 42 }, "bio"],
    ["inne, which is for events only", { ...VALID, hobbies: ["inne"] }, "hobbies"],
    ["an unknown hobby", { ...VALID, hobbies: ["joga", "brydz"] }, "hobbies"],
    ["a repeated hobby", { ...VALID, hobbies: ["joga", "joga"] }, "hobbies"],
    ["hobbies that are not a list", { ...VALID, hobbies: "joga" }, "hobbies"],
  ])("rejects %s", (_label, input, field) => {
    expect(errorKeys(input)).toEqual([field]);
  });

  it.each([[null], ["text"], [[]], [{}]])("reports every field for the body %j", (input) => {
    expect(errorKeys(input)).toEqual(["bio", "hobbies", "name"]);
  });
});

describe("the profile_bio_hobbies migration", () => {
  const file = readdirSync(MIGRATIONS_DIR).find((name) => name.endsWith("_profile_bio_hobbies.sql"));
  if (!file) throw new Error("no *_profile_bio_hobbies.sql migration found");
  const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");

  it("limits the self-description to the same length as the app", () => {
    const max = /char_length\(bio\)\s*<=\s*(\d+)/.exec(sql)?.[1];
    expect(Number(max)).toBe(BIO_MAX_LENGTH);
  });

  it("allows exactly the hobby slugs of the app", () => {
    const list = /hobbies\s*<@\s*array\[([^\]]*)\]/i.exec(sql)?.[1] ?? "";
    const slugs = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect([...slugs].sort()).toEqual([...HOBBY_TAG_SLUGS].sort());
  });
});
