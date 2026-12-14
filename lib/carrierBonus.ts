// Per-carrier bonus-eligible percentage for the Monthly Producer Bonus's
// "Carriers Bonusable Premium Percentages" — confirmed directly with the
// agency (the official chart), same as lib/bonusTiers.ts's own thresholds.
// Change only on an explicit instruction to update the real percentages,
// not as a guess. "Only business with Pinnacle carriers qualify" per the
// chart's own footnote — any carrier not listed here counts at 0%.
export const CARRIER_BONUS_PERCENTAGE: Record<string, number> = {
  Transamerica: 1,
  "Mutual of Omaha": 1,
  Foresters: 1,
  "Kansas City Life": 1,
  "Legal & General": 1,
  "United Home Life": 1,
  "Royal Neighbors": 1,
  Corebridge: 1,
  "SBLI Quility Term": 1,
  "American Home Life": 0.75,
  "Liberty Bankers": 0.75,
  Ethos: 0.5,
};

/** Matched case/whitespace-insensitively, same as plansForCarrierName in
 *  PolicySubmitForm.tsx — Policy.carrier is free text, so a sale logged as
 *  "transamerica " must still match "Transamerica" above. */
export function carrierBonusPercentage(carrierName: string): number {
  const norm = carrierName.trim().toLowerCase();
  const match = Object.entries(CARRIER_BONUS_PERCENTAGE).find(
    ([name]) => name.trim().toLowerCase() === norm,
  );
  return match?.[1] ?? 0;
}

export function bonusEligibleAP(annualPremium: number, carrierName: string): number {
  return annualPremium * carrierBonusPercentage(carrierName);
}
