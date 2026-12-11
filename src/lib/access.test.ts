import { describe, it, expect } from "vitest";

import { nameGate, signinRedirect } from "@/lib/access";

const ID = "3f1c2b9e-8a4d-4e6f-9b1a-2c3d4e5f6a7b";

describe("signinRedirect", () => {
  it("sends the map to the plain sign-in page", () => {
    expect(signinRedirect("/", "")).toBe("/auth/signin");
  });

  it("remembers any other page, query included, as next", () => {
    expect(signinRedirect(`/wydarzenia/${ID}`, "")).toBe(`/auth/signin?next=%2Fwydarzenia%2F${ID}`);
    expect(signinRedirect("/profil/imie", "?next=%2F")).toBe("/auth/signin?next=%2Fprofil%2Fimie%3Fnext%3D%252F");
  });
});

describe("nameGate", () => {
  it("lets a user with a name through everywhere", () => {
    for (const pathname of ["/", `/wydarzenia/${ID}`, "/api/events", "/profil/imie"]) {
      expect(nameGate({ pathname, search: "", hasName: true })).toEqual({ kind: "allow" });
    }
  });

  it.each(["/profil/imie", "/api/profile/name", "/api/auth/signout", "/auth/signin", "/_astro/app.js", "/favicon.png"])(
    "lets a user without a name reach %s (needed to set a name or leave)",
    (pathname) => {
      expect(nameGate({ pathname, search: "", hasName: false })).toEqual({ kind: "allow" });
    },
  );

  it("refuses the API to a user without a name", () => {
    expect(nameGate({ pathname: "/api/events", search: "", hasName: false })).toEqual({ kind: "forbidden" });
  });

  it("sends a user without a name from the map to the name page", () => {
    expect(nameGate({ pathname: "/", search: "", hasName: false })).toEqual({
      kind: "redirect",
      location: "/profil/imie",
    });
  });

  it("remembers the page a user without a name asked for", () => {
    expect(nameGate({ pathname: `/wydarzenia/${ID}`, search: "", hasName: false })).toEqual({
      kind: "redirect",
      location: `/profil/imie?next=%2Fwydarzenia%2F${ID}`,
    });
  });
});
