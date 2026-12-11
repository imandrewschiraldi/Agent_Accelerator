import { describe, expect, it } from "vitest";
import { hasConsent } from "@/lib/outbound/consent";

describe("hasConsent", () => {
  it("is false for null/undefined", () => {
    expect(hasConsent(null)).toBe(false);
    expect(hasConsent(undefined)).toBe(false);
  });

  it("is false for an empty or whitespace-only string", () => {
    expect(hasConsent("")).toBe(false);
    expect(hasConsent("   ")).toBe(false);
  });

  it("is true for any non-empty value, never inferred from its content", () => {
    expect(hasConsent("Yes")).toBe(true);
    expect(hasConsent("No")).toBe(true);
    expect(hasConsent("x")).toBe(true);
  });
});
