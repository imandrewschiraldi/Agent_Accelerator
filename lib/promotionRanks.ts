import { parseCompLevelNumber } from "@/lib/commission";

// The agency's production-rank ladder ("Pinnacle Promotional Chart") —
// confirmed directly with the agency; change here only on an explicit
// instruction to update the chart, not as a guess. Distinct from
// BONUS_TIERS (lib/bonusTiers.ts): bonus is a monthly cash payout, this is
// an ongoing production RANK (and the override % an agent is paid at),
// reviewed monthly but never reset — once reached, a rank sticks.
export type RankCode =
  | "A"
  | "JA"
  | "SA"
  | "TP"
  | "EP"
  | "D"
  | "SD"
  | "RSD"
  | "NSD"
  | "EMD"
  | "AMB"
  | "PC"
  | "CH"
  | "JP"
  | "SP"
  | "MP";

export type RankDef = {
  code: RankCode;
  label: string;
  /** Display string for the override percentage — always just the plain
   *  number (e.g. "140%"). */
  overrideLabel: string;
  /** The same override as a plain number. Used to translate an agent's
   *  admin-set Profile Comp Level (User.compLevel, the same field
   *  commissions are actually calculated from) into a starting rank — see
   *  rankForCompLevelPercent below. */
  overridePercent: number;
  /** Lower ranks (Associate through Elite Producer) are judged on the
   *  agent's own issued volume alone. Director and up are judged on team
   *  volume (their own + their whole downline's) instead. */
  volumeType: "PERSONAL" | "TEAM";
  /** The TV (or PV, for volumeType PERSONAL) threshold to reach this rank. */
  threshold: number;
  /** Director and Sales Director can also qualify on personal volume alone
   *  instead of hitting the team-volume threshold — the chart's "$X TV or
   *  $Y PV" alternate path. */
  altPersonalThreshold?: number;
  /** Director only — "5 Writer Minimum": at least this many downline
   *  members (direct or indirect) must have written at least one issued
   *  policy of their own. */
  writerMinimum?: number;
  /** Director only — "no more than 25k counts on your personal pen": of
   *  the team-volume threshold, at most this much of it can come from the
   *  candidate's own personal volume: real downline production has to make
   *  up the rest. Doesn't apply to the alternate personal-volume path. */
  personalCapTowardTeam?: number;
  /** Sales Director and up — how many DIRECT reports must have
   *  independently reached at least the given rank. Distinct downline
   *  members are required per slot (one highly-ranked report can't fill
   *  more than one slot at once). */
  downlineRequirement?: Partial<Record<RankCode, number>>;
};

// Ordered bottom to top — index in this array is the rank's "level".
export const RANK_LADDER: RankDef[] = [
  { code: "A", label: "Associate", overrideLabel: "70%", overridePercent: 70, volumeType: "PERSONAL", threshold: 0 },
  { code: "JA", label: "Junior Associate", overrideLabel: "75%", overridePercent: 75, volumeType: "PERSONAL", threshold: 10_000 },
  { code: "SA", label: "Senior Associate", overrideLabel: "80%", overridePercent: 80, volumeType: "PERSONAL", threshold: 15_000 },
  { code: "TP", label: "Top Producer", overrideLabel: "85%", overridePercent: 85, volumeType: "PERSONAL", threshold: 20_000 },
  { code: "EP", label: "Elite Producer", overrideLabel: "90%", overridePercent: 90, volumeType: "PERSONAL", threshold: 25_000 },
  {
    code: "D",
    label: "Director",
    overrideLabel: "95%",
    overridePercent: 95,
    volumeType: "TEAM",
    threshold: 50_000,
    altPersonalThreshold: 40_000,
    writerMinimum: 5,
    personalCapTowardTeam: 25_000,
  },
  {
    code: "SD",
    label: "Sales Director",
    overrideLabel: "100%",
    overridePercent: 100,
    volumeType: "TEAM",
    threshold: 100_000,
    altPersonalThreshold: 50_000,
    downlineRequirement: { D: 2 },
  },
  {
    code: "RSD",
    label: "Regional Sales Director",
    overrideLabel: "105%",
    overridePercent: 105,
    volumeType: "TEAM",
    threshold: 150_000,
    altPersonalThreshold: 60_000,
    downlineRequirement: { D: 3 },
  },
  {
    code: "NSD",
    label: "National Sales Director",
    overrideLabel: "110%",
    overridePercent: 110,
    volumeType: "TEAM",
    threshold: 250_000,
    altPersonalThreshold: 80_000,
    downlineRequirement: { SD: 1, D: 2 },
  },
  {
    code: "EMD",
    label: "Executive Marketing Director",
    overrideLabel: "115%",
    overridePercent: 115,
    volumeType: "TEAM",
    threshold: 350_000,
    downlineRequirement: { RSD: 1, SD: 1, D: 2 },
  },
  {
    code: "AMB",
    label: "Ambassador",
    overrideLabel: "120%",
    overridePercent: 120,
    volumeType: "TEAM",
    threshold: 500_000,
    downlineRequirement: { EMD: 1, RSD: 1, SD: 1, D: 1 },
  },
  {
    code: "PC",
    label: "Presidential Council",
    overrideLabel: "125%",
    overridePercent: 125,
    volumeType: "TEAM",
    threshold: 750_000,
    downlineRequirement: { EMD: 1, RSD: 1, SD: 1, D: 2 },
  },
  {
    code: "CH",
    label: "Chairman Council",
    overrideLabel: "130%",
    overridePercent: 130,
    volumeType: "TEAM",
    threshold: 1_250_000,
    downlineRequirement: { AMB: 1, EMD: 1, SD: 1, NSD: 1 },
  },
  {
    code: "JP",
    label: "Junior Partner",
    overrideLabel: "135%",
    overridePercent: 135,
    volumeType: "TEAM",
    threshold: 2_000_000,
    downlineRequirement: { AMB: 2, EMD: 2, SD: 2, D: 5 },
  },
  {
    code: "SP",
    label: "Senior Partner",
    overrideLabel: "140%",
    overridePercent: 140,
    volumeType: "TEAM",
    threshold: 2_500_000,
    downlineRequirement: { AMB: 2, EMD: 3, SD: 2, D: 5 },
  },
  {
    code: "MP",
    label: "Managing Partner",
    overrideLabel: "145%",
    overridePercent: 145,
    volumeType: "TEAM",
    threshold: 3_500_000,
    downlineRequirement: { AMB: 3, EMD: 3, SD: 3, D: 5 },
  },
];

/** Translates an agent's admin-set Profile Comp Level (User.compLevel,
 *  parsed via parseCompLevelNumber — the same number commissions are
 *  actually calculated from) into a starting rank: the highest rank whose
 *  own override is at or below it. A veteran hire brought on at, say, a
 *  110% comp level starts the ladder at National Sales Director instead of
 *  grinding back up from Associate. Null/unparseable input (no Comp Level
 *  set yet) returns the bottom rung, same as a brand-new agent. */
export function rankForCompLevelPercent(percent: number | null): RankCode {
  let floor: RankCode = RANK_LADDER[0].code;
  if (percent === null) return floor;
  for (const rank of RANK_LADDER) {
    if (rank.overridePercent <= percent) floor = rank.code;
  }
  return floor;
}

/** The rank title for a raw Profile Comp Level string (e.g. "90%" ->
 *  "Elite Producer"), using the same floor logic as rankForCompLevelPercent
 *  — so a veteran hire's non-exact comp level (e.g. "92%") still resolves
 *  to the nearest rung at or below it, same as everywhere else on the
 *  ladder. Returns null only when the field itself is empty/unparseable,
 *  so callers can fall back to showing the raw string as typed. */
export function rankLabelForCompLevel(compLevel: string | null | undefined): string | null {
  const pct = parseCompLevelNumber(compLevel);
  if (pct === null) return null;
  return rankByCode(rankForCompLevelPercent(pct)).label;
}

const RANK_ORDER: Record<RankCode, number> = Object.fromEntries(
  RANK_LADDER.map((r, i) => [r.code, i]),
) as Record<RankCode, number>;

export function rankOrder(code: RankCode): number {
  return RANK_ORDER[code];
}

export function rankByCode(code: RankCode): RankDef {
  return RANK_LADDER[RANK_ORDER[code]];
}

export function nextRankOf(code: RankCode): RankDef | null {
  const i = RANK_ORDER[code];
  return i + 1 < RANK_LADDER.length ? RANK_LADDER[i + 1] : null;
}

/** Whether a set of direct-report ranks satisfies a downline composition
 *  requirement (e.g. Ambassador's "1 NSD + 1 RSD + 1 SD + 1 D") — each slot
 *  needs its OWN distinct downline member, so one very senior report can't
 *  be double-counted to fill more than one slot. Processes the most
 *  demanding tier first and greedily assigns it the lowest-ranked member
 *  that still qualifies, leaving higher-ranked members free for whatever's
 *  left (though since tiers only get less demanding from here, that's
 *  mostly for determinism, not correctness). */
export function meetsDownlineRequirement(
  directReportRanks: RankCode[],
  requirement: Partial<Record<RankCode, number>>,
): boolean {
  const available = directReportRanks.map(rankOrder).sort((a, b) => a - b);
  const tiers = (Object.entries(requirement) as [RankCode, number][])
    .map(([code, count]) => ({ minOrder: rankOrder(code), count }))
    .sort((a, b) => b.minOrder - a.minOrder);

  for (const tier of tiers) {
    const eligible: number[] = [];
    for (let i = 0; i < available.length; i++) {
      if (available[i] >= tier.minOrder) eligible.push(i);
    }
    if (eligible.length < tier.count) return false;
    // Consume the `count` lowest-ranked eligible members (indices are
    // already ascending since `available` is sorted).
    const toRemove = new Set(eligible.slice(0, tier.count));
    for (let i = available.length - 1; i >= 0; i--) {
      if (toRemove.has(i)) available.splice(i, 1);
    }
  }
  return true;
}
