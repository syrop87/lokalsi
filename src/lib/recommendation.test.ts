import { describe, expect, it } from "vitest";

import { isRecommended } from "@/lib/recommendation";
import type { TagSlug } from "@/lib/tags";

describe("isRecommended", () => {
  it.each<[string, TagSlug[], TagSlug[], boolean]>([
    ["one shared tag", ["szachy", "joga"], ["joga", "rower"], true],
    ["several shared tags", ["joga", "rower"], ["rower", "joga"], true],
    ["no shared tag", ["szachy"], ["joga"], false],
    ["a user without hobbies", ["joga"], [], false],
    ["an event without tags", [], ["joga"], false],
    ["inne on both sides", ["inne"], ["inne"], false],
    ["inne next to a real match", ["inne", "joga"], ["joga"], true],
  ])("%s", (_name, eventTags, hobbies, expected) => {
    expect(isRecommended(eventTags, hobbies)).toBe(expected);
  });
});
