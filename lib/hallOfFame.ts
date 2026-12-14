// President's Club's Life track crossover — confirmed with the agency
// alongside the track targets themselves (see app/api/portal/overview/
// route.ts): once an agent has personally written $200K of life premium,
// 10% of their personal annuity premium counts toward the Life track too.
// Never changes the Annuity track's own total, which always reads the
// agent's full annuity production against its own target.
const ANNUITY_CROSSOVER_LIFE_THRESHOLD = 200_000;
const ANNUITY_CROSSOVER_RATE = 0.1;

export function personalLifeTrackAP(personalLifeAP: number, personalAnnuityAP: number): number {
  if (personalLifeAP < ANNUITY_CROSSOVER_LIFE_THRESHOLD) return personalLifeAP;
  return personalLifeAP + personalAnnuityAP * ANNUITY_CROSSOVER_RATE;
}
