import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { SUGGESTED_AUTOMATIONS } from "@/lib/suggestedAutomations";

// One-time (but safe to re-run) setup for the At-Risk/Chargeback automation
// set — creates each rule in SUGGESTED_AUTOMATIONS if a rule with that exact
// name doesn't already exist, resolving each one's stage by name at seed
// time rather than baking in an id. Never touches a rule an admin already
// has (even one they've since edited or disabled) — matched by name, same
// "find-or-create" idempotency the pipeline stage seed route uses for its
// own organizational (no-systemKey) stages.
export async function POST() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  let created = 0;
  const skipped: string[] = [];

  for (const suggestion of SUGGESTED_AUTOMATIONS) {
    const existing = await db.automationRule.findFirst({ where: { name: suggestion.name } });
    if (existing) {
      skipped.push(suggestion.name);
      continue;
    }

    const stage = await db.pipelineStage.findFirst({
      where: { phase: suggestion.phase, name: suggestion.stageName },
      select: { id: true },
    });
    if (!stage) {
      skipped.push(`${suggestion.name} (stage "${suggestion.stageName}" not found — run Pipeline Stages setup first)`);
      continue;
    }

    await db.automationRule.create({
      data: {
        name: suggestion.name,
        phase: suggestion.phase,
        triggerType: suggestion.triggerType,
        triggerConfig: { stageId: stage.id, ...(suggestion.days ? { days: suggestion.days } : {}) },
        actionType: suggestion.actionType,
        actionConfig: { target: suggestion.target, message: suggestion.message },
        createdById: guard.session.user.id,
      },
    });
    created++;
  }

  return NextResponse.json({ created, skipped });
}
