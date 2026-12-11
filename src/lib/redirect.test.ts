import { describe, it, expect } from "vitest";

import { safeNextPath } from "@/lib/redirect";

const ID = "3f1c2b9e-8a4d-4e6f-9b1a-2c3d4e5f6a7b";

describe("safeNextPath", () => {
  it.each([
    [`/wydarzenia/${ID}`, "an event page"],
    ["/", "the map"],
    ["/?a=b", "a path with a query"],
    ["/profil/imie", "the name page"],
  ])("keeps %j (%s)", (input) => {
    expect(safeNextPath(input)).toBe(input);
  });

  const UNSAFE: [input: unknown, why: string][] = [
    ["//evil.example", "protocol-relative URL"],
    ["/\\evil.example", "backslash that browsers read as //"],
    ["/\t/evil.example", "tab that browsers strip, leaving //"],
    ["/\n/evil.example", "newline that browsers strip"],
    ["/ /evil.example", "space"],
    ["https://evil.example", "absolute URL"],
    ["javascript:alert(1)", "script URL"],
    ["wydarzenia/x", "relative path without a leading slash"],
    ["/api/events", "API route"],
    ["/auth/signin", "auth page (redirect loop)"],
    [`/${"a".repeat(512)}`, "513 characters"],
    ["", "empty"],
    [null, "null"],
    [undefined, "missing"],
    [["/"], "array"],
  ];

  it.each(UNSAFE)("falls back to / for %j (%s)", (input) => {
    expect(safeNextPath(input)).toBe("/");
  });
});
