import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { validateAutomationRule } from "@/lib/automationRuleValidation";
import type { AutomationActionType, AutomationTriggerType, PipelinePhase } from "@prisma/client";

const PHASES: PipelinePhase[] = ["LEAD", "CLIENT"];
const TRIGGER_TYPES: AutomationTriggerType[] = [
  "STAGE_ENTERED",
  "TIME_IN_STAGE",
  "RECORD_CREATED",
  "FIELD_THRESHOLD",
];
const ACTION_TYPES: AutomationActionType[] = ["CREATE_TASK", "ADD_TAG", "NOTIFY"];
const MAX_NAME = 80;

/** Partial update — any subset of fields can be sent (the admin UI's
 *  enable/disable toggle sends only `enabled`; the edit form sends the
 *  whole rule). Whatever the merged result looks like after applying the
 *  given fields on top of the existing row, it's re-validated as a whole
 *  — editing just `phase` without touching triggerConfig, for instance,
 *  must still be rejected if the existing stage no longer belongs to the
 *  new phase. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const existing = await db.automationRule.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Rule not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name =
    body.name !== undefined
      ? typeof body.name === "string" ? body.name.trim().slice(0, MAX_NAME) : ""
      : existing.name;
  const enabled = typeof body.enabled === "boolean" ? body.enabled : existing.enabled;
  const phase = body.phase !== undefined ? (body.phase as PipelinePhase) : existing.phase;
  const triggerType =
    body.triggerType !== undefined ? (body.triggerType as AutomationTriggerType) : existing.triggerType;
  const actionType =
    body.actionType !== undefined ? (body.actionType as AutomationActionType) : existing.actionType;
  const triggerConfig = body.triggerConfig !== undefined ? body.triggerConfig : existing.triggerConfig;
  const actionConfig = body.actionConfig !== undefined ? body.actionConfig : existing.actionConfig;

  if (body.name !== undefined && !name) {
    return NextResponse.json({ error: "A name is required." }, { status: 400 });
  }
  if (!PHASES.includes(phase)) {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!TRIGGER_TYPES.includes(triggerType)) {
    return NextResponse.json({ error: "A valid trigger type is required." }, { status: 400 });
  }
  if (!ACTION_TYPES.includes(actionType)) {
    return NextResponse.json({ error: "A valid action type is required." }, { status: 400 });
  }

  const validation = await validateAutomationRule({ phase, triggerType, triggerConfig, actionType, actionConfig });
  if ("error" in validation) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const rule = await db.automationRule.update({
    where: { id },
    data: { name, enabled, phase, triggerType, triggerConfig, actionType, actionConfig },
  });

  return NextResponse.json({ rule });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  await db.automationRule.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
