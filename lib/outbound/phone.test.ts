import { describe, expect, it } from "vitest";
import { normalizeToE164, normalizeRowPhones } from "@/lib/outbound/phone";

describe("normalizeToE164", () => {
  it("adds +1 to a plain 10-digit number", () => {
    expect(normalizeToE164("5551234567")).toBe("+15551234567");
  });

  it("strips formatting before normalizing", () => {
    expect(normalizeToE164("(555) 123-4567")).toBe("+15551234567");
  });

  it("accepts an 11-digit number already starting with 1", () => {
    expect(normalizeToE164("15551234567")).toBe("+15551234567");
  });

  it("rejects an 11-digit number not starting with 1", () => {
    expect(normalizeToE164("25551234567")).toBeNull();
  });

  it("rejects too few digits", () => {
    expect(normalizeToE164("12345")).toBeNull();
  });

  it("rejects non-numeric garbage", () => {
    expect(normalizeToE164("not a phone")).toBeNull();
  });
});

describe("normalizeRowPhones", () => {
  it("assigns priority by original column position", () => {
    expect(normalizeRowPhones(["5551110000", "5552220000"])).toEqual([
      { phoneE164: "+15551110000", priority: 1 },
      { phoneE164: "+15552220000", priority: 2 },
    ]);
  });

  it("drops blanks and invalid numbers", () => {
    expect(normalizeRowPhones(["", null, undefined, "bad", "5551110000"])).toEqual([
      { phoneE164: "+15551110000", priority: 5 },
    ]);
  });

  it("collapses an exact duplicate within the row, keeping the first priority", () => {
    expect(normalizeRowPhones(["5551110000", "(555) 111-0000"])).toEqual([
      { phoneE164: "+15551110000", priority: 1 },
    ]);
  });

  it("returns an empty array when nothing is valid", () => {
    expect(normalizeRowPhones([null, "", "abc"])).toEqual([]);
  });
});
