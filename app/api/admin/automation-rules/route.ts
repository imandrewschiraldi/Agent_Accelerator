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

export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const rules = await db.automationRule.findMany({
    orderBy: [{ phase: "asc" }, { createdAt: "desc" }],
    include: { createdBy: { select: { name: true } } },
  });

  return NextResponse.json({ rules });
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  const phase = body?.phase as PipelinePhase | undefined;
  const triggerType = body?.triggerType as AutomationTriggerType | undefined;
  const actionType = body?.actionType as AutomationActionType | undefined;
  const triggerConfig = body?.triggerConfig ?? {};
  const actionConfig = body?.actionConfig ?? {};

  if (!name) {
    return NextResponse.json({ error: "A name is required." }, { status: 400 });
  }
  if (!phase || !PHASES.includes(phase)) {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!triggerType || !TRIGGER_TYPES.includes(triggerType)) {
    return NextResponse.json({ error: "A valid trigger type is required." }, { status: 400 });
  }
  if (!actionType || !ACTION_TYPES.includes(actionType)) {
    return NextResponse.json({ error: "A valid action type is required." }, { status: 400 });
  }

  const validation = await validateAutomationRule({ phase, triggerType, triggerConfig, actionType, actionConfig });
  if ("error" in validation) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const rule = await db.automationRule.create({
    data: {
      name,
      phase,
      triggerType,
      triggerConfig,
      actionType,
      actionConfig,
      createdById: guard.session.user.id,
    },
  });

  return NextResponse.json({ rule }, { status: 201 });
}
