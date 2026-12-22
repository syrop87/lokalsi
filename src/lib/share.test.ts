import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/lib/redirect";
import { eventPath, eventShareUrl, participantProfilePath, pickShareMethod } from "@/lib/share";

const ID = "3f1c2a4e-8b7d-4c6e-9a1f-2b3c4d5e6f70";

describe("eventPath", () => {
  it("is the details route for the event id", () => {
    expect(eventPath(ID)).toBe(`/wydarzenia/${ID}`);
  });

  it("encodes characters that would break the path", () => {
    expect(eventPath("a/b?c")).toBe("/wydarzenia/a%2Fb%3Fc");
  });
});

describe("participantProfilePath", () => {
  const USER_ID = "9b2d7c10-5e4f-4a3b-8c6d-1f2e3a4b5c6d";

  it("is the profile route with an encoded way back to the event", () => {
    expect(participantProfilePath(USER_ID, ID)).toBe(`/profil/${USER_ID}?next=%2Fwydarzenia%2F${ID}`);
  });

  it("encodes characters that would break the path or the query", () => {
    const url = new URL(participantProfilePath("a/b?c", "d&e=f"), "https://lokalsi.example");
    expect(url.pathname).toBe("/profil/a%2Fb%3Fc");
    expect([...url.searchParams.keys()]).toEqual(["next"]);
    expect(url.searchParams.get("next")).toBe(eventPath("d&e=f"));
  });

  it("gives a way back the profile page accepts", () => {
    const next = new URL(participantProfilePath(USER_ID, ID), "https://lokalsi.example").searchParams.get("next");
    expect(safeNextPath(next)).toBe(eventPath(ID));
  });
});

describe("eventShareUrl", () => {
  it("is absolute on the given origin", () => {
    expect(eventShareUrl("https://lokalsi.pborys.workers.dev", ID)).toBe(
      `https://lokalsi.pborys.workers.dev/wydarzenia/${ID}`,
    );
  });
});

describe("pickShareMethod", () => {
  const noop = () => undefined;

  it("prefers the native share sheet", () => {
    expect(pickShareMethod({ share: noop, clipboard: { writeText: noop } })).toBe("native");
  });

  it("falls back to the clipboard", () => {
    expect(pickShareMethod({ clipboard: { writeText: noop } })).toBe("clipboard");
  });

  it("ignores a share property that is not a function", () => {
    expect(pickShareMethod({ share: "yes", clipboard: { writeText: noop } })).toBe("clipboard");
  });

  it("is none when neither is available", () => {
    expect(pickShareMethod({})).toBe("none");
    expect(pickShareMethod({ clipboard: {} })).toBe("none");
  });
});
