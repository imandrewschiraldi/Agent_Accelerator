import { db } from "@/lib/db";
import { rangeSince } from "@/lib/dashboardRange";
import {
  RANK_LADDER,
  type RankCode,
  type RankDef,
  rankOrder,
  rankByCode,
  nextRankOf,
  meetsDownlineRequirement,
} from "@/lib/promotionRanks";

type PromotionNode = {
  personalVolume: number;
  teamVolume: number;
  writerCount: number;
  rank: RankCode;
};

function meetsRank(
  rank: RankDef,
  personalVolume: number,
  teamVolume: number,
  writerCount: number,
  directReportRanks: RankCode[],
): boolean {
  if (rank.volumeType === "PERSONAL") {
    return personalVolume >= rank.threshold;
  }

  // TEAM — Director's "no more than 25k counts on your personal pen" caps
  // how much of the candidate's OWN volume can count toward the team-volume
  // threshold; real downline production has to make up the rest.
  let qualifyingTeamVolume = teamVolume;
  if (rank.personalCapTowardTeam !== undefined) {
    const cappedPersonal = Math.min(personalVolume, rank.personalCapTowardTeam);
    const downlineOnlyVolume = teamVolume - personalVolume;
    qualifyingTeamVolume = cappedPersonal + downlineOnlyVolume;
  }
  const meetsTeamPath = qualifyingTeamVolume >= rank.threshold;
  const meetsPersonalAltPath =
    rank.altPersonalThreshold !== undefined && personalVolume >= rank.altPersonalThreshold;
  if (!meetsTeamPath && !meetsPersonalAltPath) return false;

  if (rank.writerMinimum !== undefined && writerCount < rank.writerMinimum) return false;
  if (rank.downlineRequirement && !meetsDownlineRequirement(directReportRanks, rank.downlineRequirement)) {
    return false;
  }
  return true;
}

function evaluateRank(
  personalVolume: number,
  teamVolume: number,
  writerCount: number,
  directReportRanks: RankCode[],
): RankCode {
  let achieved: RankCode = RANK_LADDER[0].code;
  for (const rank of RANK_LADDER) {
    if (meetsRank(rank, personalVolume, teamVolume, writerCount, directReportRanks)) {
      achieved = rank.code;
    }
  }
  return achieved;
}

/** Every user's own (id, managerId) pair plus their calendar-YTD issued LIFE
 *  premium — the same "personal volume" the Pinnacle chart judges Associate
 *  through Elite Producer on, and the base every rank above that rolls up
 *  into team volume. Same YTD window as Hall of Fame (see its own "Life"
 *  track) — a rank, once reached, isn't meant to reset monthly the way the
 *  cash bonus schedule does. */
async function loadHierarchyVolumes(): Promise<{
  childrenByManager: Map<string, string[]>;
  personalVolumeById: Map<string, number>;
}> {
  const yearStart = rangeSince("ytd")!;
  const [users, grouped] = await Promise.all([
    db.user.findMany({ select: { id: true, managerId: true } }),
    db.policy.groupBy({
      by: ["agentId"],
      where: {
        status: "ISSUED",
        issuedAt: { gte: yearStart },
        line: "LIFE",
        agentId: { not: null },
      },
      _sum: { annualPremium: true },
    }),
  ]);

  const childrenByManager = new Map<string, string[]>();
  const personalVolumeById = new Map<string, number>();
  for (const u of users) {
    personalVolumeById.set(u.id, 0);
    if (!u.managerId) continue;
    const siblings = childrenByManager.get(u.managerId);
    if (siblings) siblings.push(u.id);
    else childrenByManager.set(u.managerId, [u.id]);
  }
  for (const g of grouped) {
    if (g.agentId) personalVolumeById.set(g.agentId, Number(g._sum.annualPremium ?? 0));
  }

  return { childrenByManager, personalVolumeById };
}

/** Computes every user's rank in one pass, leaves (no downline) first —
 *  a parent's rank depends on its direct reports' own already-computed
 *  ranks (the downline composition requirements), and team volume
 *  telescopes the same way: each node's team volume is its own personal
 *  volume plus the sum of its direct children's ALREADY-ROLLED-UP team
 *  volumes, so every descendant is only counted once however deep the tree
 *  goes. */
function computeAllRanks(
  allIds: string[],
  childrenByManager: Map<string, string[]>,
  personalVolumeById: Map<string, number>,
): Map<string, PromotionNode> {
  const result = new Map<string, PromotionNode>();
  const visiting = new Set<string>();

  function visit(userId: string): PromotionNode {
    const cached = result.get(userId);
    if (cached) return cached;
    if (visiting.has(userId)) {
      // A malformed cyclic manager chain — treat as a leaf instead of
      // recursing forever. Should never happen with real org data.
      const fallback: PromotionNode = {
        personalVolume: 0,
        teamVolume: 0,
        writerCount: 0,
        rank: RANK_LADDER[0].code,
      };
      result.set(userId, fallback);
      return fallback;
    }
    visiting.add(userId);

    const childIds = childrenByManager.get(userId) ?? [];
    const childNodes = childIds.map(visit);
    const personalVolume = personalVolumeById.get(userId) ?? 0;
    const teamVolume = personalVolume + childNodes.reduce((sum, c) => sum + c.teamVolume, 0);
    const writerCount =
      (personalVolume > 0 ? 1 : 0) + childNodes.reduce((sum, c) => sum + c.writerCount, 0);
    const directReportRanks = childIds.map((id) => result.get(id)!.rank);
    const rank = evaluateRank(personalVolume, teamVolume, writerCount, directReportRanks);

    const node: PromotionNode = { personalVolume, teamVolume, writerCount, rank };
    visiting.delete(userId);
    result.set(userId, node);
    return node;
  }

  for (const id of allIds) visit(id);
  return result;
}

export type PromotionStatus = {
  rank: RankCode;
  rankLabel: string;
  overrideLabel: string;
  nextRank: RankCode | null;
  nextRankLabel: string | null;
  nextOverrideLabel: string | null;
  nextVolumeType: "PERSONAL" | "TEAM" | null;
  /** 1-based — Associate is level 1. */
  level: number;
  totalLevels: number;
  personalVolume: number;
  teamVolume: number;
  /** Whichever volume the NEXT rank actually judges on (personal or team) —
   *  what the progress bar / "$X to go" line should read against. Doesn't
   *  attempt to represent the PV-alternate path (Director/Sales Director)
   *  or downline composition requirements as a single number. */
  progressVolume: number;
  progressTarget: number;
  progressPct: number;
  amountToGo: number;
};

export async function getPromotionStatus(agentId: string): Promise<PromotionStatus> {
  const { childrenByManager, personalVolumeById } = await loadHierarchyVolumes();
  const allIds = [...personalVolumeById.keys()];
  const nodes = computeAllRanks(allIds, childrenByManager, personalVolumeById);

  const node = nodes.get(agentId) ?? {
    personalVolume: 0,
    teamVolume: 0,
    writerCount: 0,
    rank: RANK_LADDER[0].code,
  };
  const rankDef = rankByCode(node.rank);
  const nextRankDef = nextRankOf(node.rank);

  const progressVolume = nextRankDef
    ? nextRankDef.volumeType === "PERSONAL"
      ? node.personalVolume
      : node.teamVolume
    : node.personalVolume;
  const progressTarget = nextRankDef?.threshold ?? rankDef.threshold;
  const progressPct =
    progressTarget > 0 ? Math.min(100, Math.round((progressVolume / progressTarget) * 100)) : 100;

  return {
    rank: node.rank,
    rankLabel: rankDef.label,
    overrideLabel: rankDef.overrideLabel,
    nextRank: nextRankDef?.code ?? null,
    nextRankLabel: nextRankDef?.label ?? null,
    nextOverrideLabel: nextRankDef?.overrideLabel ?? null,
    nextVolumeType: nextRankDef?.volumeType ?? null,
    level: rankOrder(node.rank) + 1,
    totalLevels: RANK_LADDER.length,
    personalVolume: node.personalVolume,
    teamVolume: node.teamVolume,
    progressVolume,
    progressTarget,
    progressPct,
    amountToGo: Math.max(0, progressTarget - progressVolume),
  };
}
