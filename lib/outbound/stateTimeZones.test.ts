import { describe, expect, it } from "vitest";
import { getStateTimeZone } from "@/lib/outbound/stateTimeZones";

describe("getStateTimeZone", () => {
  it("maps a known state code to its zone, case-insensitively", () => {
    expect(getStateTimeZone("CA")).toBe("America/Los_Angeles");
    expect(getStateTimeZone("ca")).toBe("America/Los_Angeles");
    expect(getStateTimeZone("AZ")).toBe("America/Phoenix");
  });

  it("falls back to America/New_York for null, unknown, or empty input", () => {
    expect(getStateTimeZone(null)).toBe("America/New_York");
    expect(getStateTimeZone(undefined)).toBe("America/New_York");
    expect(getStateTimeZone("ZZ")).toBe("America/New_York");
  });
});
