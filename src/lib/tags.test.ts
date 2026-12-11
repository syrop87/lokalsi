import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect } from "vitest";

import { EVENT_TAGS, HOBBY_TAG_SLUGS, tagLabel } from "@/lib/tags";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

// Reads the slug list of the events tag check constraint straight from the migration SQL.
function migrationTagSlugs(): string[] {
  const file = readdirSync(MIGRATIONS_DIR).find((name) => name.endsWith("_events.sql"));
  if (!file) throw new Error("no *_events.sql migration found");
  const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
  const match = /tags\s*<@\s*array\[([^\]]*)\]/i.exec(sql);
  if (!match) throw new Error("tag check array not found in the events migration");
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe("EVENT_TAGS", () => {
  it("has 16 unique slugs, the 15 hobbies followed by inne", () => {
    const slugs = EVENT_TAGS.map((t) => t.slug);
    expect(slugs).toHaveLength(16);
    expect(new Set(slugs).size).toBe(16);
    expect(slugs.at(-1)).toBe("inne");
  });

  it("matches the slug set of the events migration's tag check", () => {
    const slugs = EVENT_TAGS.map((t) => t.slug);
    expect(new Set(migrationTagSlugs())).toEqual(new Set(slugs));
  });
});

describe("HOBBY_TAG_SLUGS", () => {
  it("lists the 15 hobby slugs and excludes inne", () => {
    expect(HOBBY_TAG_SLUGS).toHaveLength(15);
    expect(HOBBY_TAG_SLUGS).not.toContain("inne");
  });
});

describe("tagLabel", () => {
  it("returns the Polish label for a slug", () => {
    expect(tagLabel("obserwowanie-ptakow")).toBe("obserwowanie ptaków");
    expect(tagLabel("pilka-nozna")).toBe("piłka nożna");
  });
});
