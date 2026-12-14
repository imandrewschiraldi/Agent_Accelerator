import { describe, expect, it } from "vitest";
import { personalLifeTrackAP } from "./hallOfFame";

describe("personalLifeTrackAP", () => {
  it("returns raw life AP below the $200K threshold, ignoring annuity entirely", () => {
    expect(personalLifeTrackAP(150_000, 500_000)).toBe(150_000);
  });

  it("credits 10% of annuity AP once life AP reaches $200K", () => {
    expect(personalLifeTrackAP(200_000, 100_000)).toBe(210_000);
  });

  it("credits 10% of annuity AP above the threshold too", () => {
    expect(personalLifeTrackAP(350_000, 60_000)).toBe(356_000);
  });

  it("adds nothing when there's no annuity production", () => {
    expect(personalLifeTrackAP(250_000, 0)).toBe(250_000);
  });
});
