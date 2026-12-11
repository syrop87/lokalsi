import { describe, expect, it } from "vitest";

import { eventPath, eventShareUrl, pickShareMethod } from "@/lib/share";

const ID = "3f1c2a4e-8b7d-4c6e-9a1f-2b3c4d5e6f70";

describe("eventPath", () => {
  it("is the details route for the event id", () => {
    expect(eventPath(ID)).toBe(`/wydarzenia/${ID}`);
  });

  it("encodes characters that would break the path", () => {
    expect(eventPath("a/b?c")).toBe("/wydarzenia/a%2Fb%3Fc");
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
