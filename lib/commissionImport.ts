import Papa from "papaparse";
import { db } from "@/lib/db";
import { getStageTarget, logStageChanges } from "@/lib/pipelineSync";
import { runStageEnteredAutomations } from "@/lib/automationEngine";
import { checkAndAwardGoals, checkAndAwardIssuedPremiumMilestones } from "@/lib/personalDashboard";
import { checkAndAlertPromotionThreshold } from "@/lib/promotionThresholds";
import type { PolicyStatus } from "@prisma/client";

// Which column in a carrier's commission/pending-business export holds the
// policy number (the match key back to our own Policy.policyNumber) and
// which holds the status text. issuedDateField is optional — only used to
// backfill issuedAt on a row whose mapped stage is Issued and whose policy
// doesn't already have one on file.
export type CommissionColumnMapping = {
  policyNumberField: string;
  statusField: string;
  issuedDateField?: string;
};

export type ParsedCommissionRow = {
  line: number;
  policyNumber: string;
  rawStatus: string;
  issuedDateRaw?: string;
};

function normalizeHeader(header: string) {
  return header
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, " ");
}

function normalizePolicyNumber(raw: string) {
  return raw.trim().toLowerCase();
}

export function parseCommissionCsv(
  fileContent: string,
  mapping: CommissionColumnMapping,
): { rows: ParsedCommissionRow[]; errors: { line: number; message: string }[] } {
  const parsed = Papa.parse<Record<string, string>>(fileContent, {
    header: true,
    skipEmptyLines: true,
    transformHeader: normalizeHeader,
  });

  const policyNumberField = normalizeHeader(mapping.policyNumberField);
  const statusField = normalizeHeader(mapping.statusField);
  const issuedDateField = mapping.issuedDateField ? normalizeHeader(mapping.issuedDateField) : undefined;

  const rows: ParsedCommissionRow[] = [];
  const errors: { line: number; message: string }[] = [];

  parsed.data.forEach((record, index) => {
    const line = index + 2;
    const policyNumber = record[policyNumberField]?.trim() ?? "";
    const rawStatus = record[statusField]?.trim() ?? "";

    if (!policyNumber) {
      errors.push({ line, message: "Missing policy number" });
      return;
    }
    if (!rawStatus) {
      errors.push({ line, message: "Missing status" });
      return;
    }

    rows.push({
      line,
      policyNumber,
      rawStatus,
      issuedDateRaw: issuedDateField ? record[issuedDateField]?.trim() || undefined : undefined,
    });
  });

  return { rows, errors };
}

export type CommissionImportPreviewRow = ParsedCommissionRow & {
  matched: boolean;
  policyId?: string;
  clientName?: string;
  carrier?: string;
  currentStatus?: PolicyStatus;
};

/** Looks up every row's policy by policy number (case/whitespace-insensitive)
 *  so the admin can see what will actually change before confirming. Doesn't
 *  filter by carrier — Policy.carrier is free text an agent typed, so it's
 *  surfaced per row for a sanity check instead of used as a hard filter that
 *  could silently drop a real match over a wording difference. */
export async function previewCommissionImport(
  rows: ParsedCommissionRow[],
): Promise<CommissionImportPreviewRow[]> {
  const numbers = [...new Set(rows.map((r) => normalizePolicyNumber(r.policyNumber)))];
  const policies = await db.policy.findMany({
    where: { policyNumber: { not: null } },
    select: { id: true, policyNumber: true, clientName: true, carrier: true, status: true },
  });
  const byNumber = new Map(
    policies
      .filter((p) => p.policyNumber && numbers.includes(normalizePolicyNumber(p.policyNumber)))
      .map((p) => [normalizePolicyNumber(p.policyNumber!), p]),
  );

  return rows.map((row) => {
    const match = byNumber.get(normalizePolicyNumber(row.policyNumber));
    return {
      ...row,
      matched: !!match,
      policyId: match?.id,
      clientName: match?.clientName,
      carrier: match?.carrier,
      currentStatus: match?.status,
    };
  });
}

function parseIssuedDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export type CommissionImportResult = {
  updated: number;
  unmatched: ParsedCommissionRow[];
  unmapped: ParsedCommissionRow[];
};

/** Applies a confirmed status-value -> PipelineStage mapping to every row
 *  that matched a real policy, reusing the exact same stage-move side
 *  effects (status/issuedAt sync, PolicyStatusHistory, PipelineStageHistory,
 *  stage-entered automations, goal checks) as the Book of Business board's
 *  own bulk "move to stage" action, so a CSV-driven move behaves identically
 *  to a manual one. */
export async function applyCommissionImport(
  rows: ParsedCommissionRow[],
  statusValueMap: Record<string, string>,
  changedById: string,
): Promise<CommissionImportResult> {
  const numbers = [...new Set(rows.map((r) => normalizePolicyNumber(r.policyNumber)))];
  const policies = await db.policy.findMany({
    where: { policyNumber: { not: null } },
    select: { id: true, policyNumber: true, status: true, issuedAt: true, pipelineStageId: true, agentId: true },
  });
  const byNumber = new Map(
    policies
      .filter((p) => p.policyNumber && numbers.includes(normalizePolicyNumber(p.policyNumber)))
      .map((p) => [normalizePolicyNumber(p.policyNumber!), p]),
  );

  type Matched = { row: ParsedCommissionRow; policy: (typeof policies)[number]; stageId: string };
  const matched: Matched[] = [];
  const unmatched: ParsedCommissionRow[] = [];
  const unmapped: ParsedCommissionRow[] = [];

  for (const row of rows) {
    const policy = byNumber.get(normalizePolicyNumber(row.policyNumber));
    if (!policy) {
      unmatched.push(row);
      continue;
    }
    const stageId = statusValueMap[row.rawStatus];
    if (!stageId) {
      unmapped.push(row);
      continue;
    }
    matched.push({ row, policy, stageId });
  }

  const byStage = new Map<string, Matched[]>();
  for (const m of matched) {
    const arr = byStage.get(m.stageId) ?? [];
    arr.push(m);
    byStage.set(m.stageId, arr);
  }

  let updated = 0;
  const agentIdsToAward = new Set<string>();

  for (const [stageId, group] of byStage) {
    const target = await getStageTarget(stageId);
    if (!target || target.phase !== "CLIENT") {
      // The preset points at a stage that no longer exists/changed phase —
      // treat every row in this group as unmapped rather than guessing.
      unmapped.push(...group.map((g) => g.row));
      continue;
    }
    const effectiveStatus = target.systemKey as PolicyStatus | null;

    await db.$transaction(
      group.map(({ policy, row }) =>
        db.policy.update({
          where: { id: policy.id },
          data: {
            pipelineStageId: stageId,
            ...(effectiveStatus
              ? {
                  status: effectiveStatus,
                  issuedAt:
                    effectiveStatus === "ISSUED"
                      ? (policy.issuedAt ?? parseIssuedDate(row.issuedDateRaw) ?? new Date())
                      : policy.issuedAt,
                }
              : {}),
          },
        }),
      ),
    );
    updated += group.length;

    const changed = effectiveStatus ? group.filter(({ policy }) => policy.status !== effectiveStatus) : [];
    if (changed.length > 0 && effectiveStatus) {
      await db.policyStatusHistory.createMany({
        data: changed.map(({ policy }) => ({
          policyId: policy.id,
          fromStatus: policy.status,
          toStatus: effectiveStatus,
          changedById,
        })),
      });
      changed.forEach(({ policy }) => policy.agentId && agentIdsToAward.add(policy.agentId));
    }

    const stageChangeRecords = group.map(({ policy }) => ({ policyId: policy.id, fromStageId: policy.pipelineStageId }));
    await logStageChanges(stageId, changedById, stageChangeRecords);
    await runStageEnteredAutomations(stageId, stageChangeRecords);
  }

  for (const agentId of agentIdsToAward) {
    await checkAndAwardGoals(agentId);
    await checkAndAwardIssuedPremiumMilestones(agentId);
    await checkAndAlertPromotionThreshold(agentId);
  }

  return { updated, unmatched, unmapped };
}
