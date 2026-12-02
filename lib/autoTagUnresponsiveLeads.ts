import { db } from "@/lib/db";
import { logStageChanges } from "@/lib/pipelineSync";
import { runStageEnteredAutomations } from "@/lib/automationEngine";

// How many logged "No Answer" contact attempts a Lead needs before this
// automation flags it — not admin-configurable (same convention as
// lib/staleStageFollowup.ts's own STALE_STAGE_DAYS) rather than a settings
// UI for one number.
export const NO_ANSWER_AUTOTAG_THRESHOLD = 3;

export const UNRESPONSIVE_TAG = "Unresponsive";

// The exact seeded Lead-phase stage name (see lib/pipelineStages.ts's
// SEED_STAGES) this automation moves a flagged Lead into. It's a purely
// organizational stage with no systemKey, so — unlike the Sold/Lost
// lookups elsewhere in this codebase — there's no protected key to read
// it by; this automation is a no-op for the stage move (the tag still
// applies) if an admin has since renamed or removed it.
const CALLBACK_LATER_STAGE_NAME = "Callback Later";

/** The third of this app's 3 specific hardcoded automations (no generic
 *  rules engine — see lib/staleStageFollowup.ts's own doc comment): a Lead
 *  that's racked up NO_ANSWER_AUTOTAG_THRESHOLD+ "No Answer" contact log
 *  entries gets tagged "Unresponsive" (so it stands out on the Contacts
 *  page the way any agent-applied tag does) and bumped to the "Callback
 *  Later" stage, the way GoHighLevel's own "no answer X times" workflow
 *  trigger works.
 *
 *  Dedup is simply already having the tag — once applied, a Lead is never
 *  re-processed even if it racks up further No Answer attempts; an agent
 *  who later makes contact removes the tag themselves from the Contacts
 *  page, same as any other tag. Skips archived, Vaulted, Sold, and
 *  Not Interested leads — none of those are "still being worked." */
export async function autoTagUnresponsiveLeads() {
  const overThreshold = await db.contactLogEntry.groupBy({
    by: ["leadId"],
    where: { status: "NO_ANSWER" },
    _count: { leadId: true },
    having: { leadId: { _count: { gte: NO_ANSWER_AUTOTAG_THRESHOLD } } },
  });
  if (overThreshold.length === 0) return { checked: 0, tagged: 0 };

  const leads = await db.lead.findMany({
    where: {
      id: { in: overThreshold.map((g) => g.leadId) },
      isArchived: false,
      isVaulted: false,
      status: { notIn: ["SOLD", "NOT_INTERESTED"] },
      NOT: { tags: { has: UNRESPONSIVE_TAG } },
    },
    select: { id: true, pipelineStageId: true },
  });
  if (leads.length === 0) return { checked: overThreshold.length, tagged: 0 };

  const callbackStage = await db.pipelineStage.findFirst({
    where: { phase: "LEAD", name: CALLBACK_LATER_STAGE_NAME },
    select: { id: true },
  });

  await Promise.all(
    leads.map((lead) =>
      db.lead.update({
        where: { id: lead.id },
        data: {
          tags: { push: UNRESPONSIVE_TAG },
          ...(callbackStage ? { pipelineStageId: callbackStage.id } : {}),
        },
      }),
    ),
  );

  if (callbackStage) {
    const stageChangeRecords = leads.map((lead) => ({ leadId: lead.id, fromStageId: lead.pipelineStageId }));
    await logStageChanges(callbackStage.id, null, stageChangeRecords);
    await runStageEnteredAutomations(callbackStage.id, stageChangeRecords);
  }

  return { checked: overThreshold.length, tagged: leads.length };
}
