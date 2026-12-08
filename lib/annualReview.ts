import { db } from "@/lib/db";
import { stageIdForSystemKey } from "@/lib/pipelineSync";
import { ANNUAL_REVIEW_STAGE_NAME } from "@/lib/pipelineStages";
import { sendPushToUser } from "@/lib/push";

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const ANNUITY_CROSS_SELL_MIN_AGE = 50;

function computeAge(dateOfBirth: Date | null, fallback: number | null): number | null {
  if (!dateOfBirth) return fallback;
  const now = new Date();
  let age = now.getFullYear() - dateOfBirth.getFullYear();
  const monthDiff = now.getMonth() - dateOfBirth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dateOfBirth.getDate())) age--;
  return age;
}

/**
 * Moves every policy that's been sitting in Submitted or Issued for a full
 * year into the "Annual Review Ready" stage — the Client pipeline's own
 * visible signal that it's time to reach back out, alongside (not instead
 * of) the calendar reminder already scheduled for the same date when the
 * policy was first submitted (see lib/calendarEvents.ts's
 * createAnnualReviewEvent). "Annual Review Ready" has no systemKey (see
 * lib/pipelineStages.ts), so this only ever moves pipelineStageId — the
 * policy's real `status` (which Hall of Fame/Leaderboard/both dashboards
 * depend on) is left exactly as it was, same rule the stage-change API
 * itself already follows for any systemKey-less stage. Safe to run more
 * than once a day: once a policy's pipelineStageId has moved, it no longer
 * matches the where clause below, so it's never re-processed.
 *
 * Among the same batch, also flags issued LIFE policyholders age 50+ as
 * annuity cross-sell candidates (a Notification + push to the owning
 * agent) — the moment a life policy comes up for its annual review is
 * exactly when it's worth checking whether the client should also be
 * offered an annuity. Only fires when an actual age is on file via the
 * originating lead; never guessed.
 */
export async function transitionDueAnnualReviews() {
  const [annualReviewStage, submittedStageId, issuedStageId] =
    await Promise.all([
      db.pipelineStage.findFirst({
        where: { phase: "CLIENT", name: ANNUAL_REVIEW_STAGE_NAME },
        select: { id: true },
      }),
      stageIdForSystemKey("CLIENT", "SUBMITTED"),
      stageIdForSystemKey("CLIENT", "ISSUED"),
    ]);

  if (!annualReviewStage) {
    // Pipeline stages have never been seeded on this account (see the
    // admin "Run Setup" button) — nothing to transition into yet.
    return { transitioned: 0, annuityCandidatesFlagged: 0 };
  }

  const dueBefore = new Date(Date.now() - ONE_YEAR_MS);
  const activeStageIds = [submittedStageId, issuedStageId].filter(
    (id): id is string => !!id,
  );
  if (activeStageIds.length === 0) return { transitioned: 0, annuityCandidatesFlagged: 0 };

  const due = await db.policy.findMany({
    where: {
      submittedAt: { lte: dueBefore },
      pipelineStageId: { in: activeStageIds },
    },
    select: {
      id: true,
      line: true,
      agentId: true,
      clientName: true,
      lead: { select: { dateOfBirth: true, age: true } },
    },
  });
  if (due.length === 0) return { transitioned: 0, annuityCandidatesFlagged: 0 };

  await db.policy.updateMany({
    where: { id: { in: due.map((p) => p.id) } },
    data: { pipelineStageId: annualReviewStage.id },
  });

  // Flag issued life policyholders age 50+ as annuity cross-sell
  // candidates right as they come up for their annual review — only when
  // an actual age is on file (via the originating lead's dateOfBirth or
  // age fallback); no linked lead or no age means no guess, so the policy
  // is transitioned above but silently skipped here.
  let annuityCandidatesFlagged = 0;
  for (const policy of due) {
    if (policy.line !== "LIFE" || !policy.agentId) continue;
    const age = computeAge(policy.lead?.dateOfBirth ?? null, policy.lead?.age ?? null);
    if (age === null || age < ANNUITY_CROSS_SELL_MIN_AGE) continue;

    await db.notification.create({
      data: {
        userId: policy.agentId,
        type: "ANNUITY_CROSS_SELL",
        payload: { clientName: policy.clientName, policyId: policy.id },
      },
    });
    await sendPushToUser(policy.agentId, {
      title: "Annuity Cross-Sell Candidate",
      body: `${policy.clientName} is due for their annual review and is age ${age}+ — a good fit to discuss an annuity.`,
      url: "/agent/book-of-business",
    });
    annuityCandidatesFlagged++;
  }

  return { transitioned: due.length, annuityCandidatesFlagged };
}
