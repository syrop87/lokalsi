import { describe, it, expect } from "vitest";

import { isInsideArea } from "@/lib/map-config";

// Expected values come from the Włochy rectangle in research §1:
// south 52.12, west 20.85, north 52.235, east 21.02 (bounds inclusive).
describe("isInsideArea", () => {
  it("accepts the centre of Włochy", () => {
    expect(isInsideArea(52.19, 20.93)).toBe(true);
  });

  it("rejects Kraków", () => {
    expect(isInsideArea(50.06, 19.94)).toBe(false);
  });

  it("rejects points just past the south and east edges", () => {
    expect(isInsideArea(52.119, 20.93)).toBe(false);
    expect(isInsideArea(52.19, 21.021)).toBe(false);
  });

  it("accepts a point exactly on the south-west corner", () => {
    expect(isInsideArea(52.12, 20.85)).toBe(true);
  });

  it("rejects swapped coordinates (lng passed as lat)", () => {
    expect(isInsideArea(20.93, 52.19)).toBe(false);
  });
});
