import { describe, expect, it } from "vitest";
import { computePersistencyPct, persistencyPayoutRate } from "./persistency";

describe("persistencyPayoutRate", () => {
  it("gives new agents the flat 85% rate", () => {
    expect(persistencyPayoutRate(null)).toBe(0.85);
  });

  it("matches each labeled band exactly", () => {
    expect(persistencyPayoutRate(70)).toBe(0.5);
    expect(persistencyPayoutRate(70.1)).toBe(0.65);
    expect(persistencyPayoutRate(74.9)).toBe(0.65);
    expect(persistencyPayoutRate(75)).toBe(0.75);
    expect(persistencyPayoutRate(79.9)).toBe(0.75);
    expect(persistencyPayoutRate(80)).toBe(0.85);
    expect(persistencyPayoutRate(84.9)).toBe(0.85);
    expect(persistencyPayoutRate(85)).toBe(0.95);
    expect(persistencyPayoutRate(89.9)).toBe(0.95);
    expect(persistencyPayoutRate(90)).toBe(1);
    expect(persistencyPayoutRate(100)).toBe(1);
  });
});

describe("computePersistencyPct", () => {
  it("returns null for an empty cohort (new agent)", () => {
    expect(computePersistencyPct([])).toBeNull();
  });

  it("ignores still-pending SUBMITTED rows", () => {
    expect(computePersistencyPct([{ status: "SUBMITTED" }])).toBeNull();
  });

  it("computes the retained share of a seasoned cohort", () => {
    const cohort = [
      { status: "ISSUED" as const },
      { status: "ISSUED" as const },
      { status: "ISSUED" as const },
      { status: "CHARGEBACK" as const },
    ];
    expect(computePersistencyPct(cohort)).toBe(75);
  });
});
