import { describe, expect, it } from "vitest";
import { bonusEligibleAP, carrierBonusPercentage } from "./carrierBonus";

describe("carrierBonusPercentage", () => {
  it("returns 100% for a listed carrier", () => {
    expect(carrierBonusPercentage("Transamerica")).toBe(1);
  });

  it("matches case/whitespace-insensitively", () => {
    expect(carrierBonusPercentage("  mutual of omaha ")).toBe(1);
  });

  it("returns the discounted rate for a partial-percentage carrier", () => {
    expect(carrierBonusPercentage("Ethos")).toBe(0.5);
  });

  it("returns 0 for a carrier not on the list", () => {
    expect(carrierBonusPercentage("Americo")).toBe(0);
  });
});

describe("bonusEligibleAP", () => {
  it("applies the carrier's percentage to the premium", () => {
    expect(bonusEligibleAP(10_000, "Liberty Bankers")).toBe(7_500);
  });

  it("zeroes out premium from an unlisted carrier", () => {
    expect(bonusEligibleAP(10_000, "Aetna")).toBe(0);
  });
});
