import { db } from "@/lib/db";
import type { AutomationActionType, AutomationTriggerType, PipelinePhase } from "@prisma/client";

type ValidationResult = { error: string } | { ok: true };

/** Shared by the admin create (POST) and update (PATCH) routes — validates
 *  that a rule's triggerConfig/actionConfig shape matches its triggerType/
 *  actionType, and that the trigger/action is actually allowed for the
 *  rule's phase (see AutomationRule's own doc comment in schema.prisma for
 *  the exact matrix this enforces). The engine (lib/automationEngine.ts)
 *  also defensively no-ops on a mismatch, but a bad save should never
 *  reach the database in the first place. */
export async function validateAutomationRule(input: {
  phase: PipelinePhase;
  triggerType: AutomationTriggerType;
  triggerConfig: unknown;
  actionType: AutomationActionType;
  actionConfig: unknown;
}): Promise<ValidationResult> {
  const { phase, triggerType, triggerConfig, actionType, actionConfig } = input;

  if (triggerType === "STAGE_ENTERED" || triggerType === "TIME_IN_STAGE") {
    const config = (triggerConfig ?? {}) as { stageId?: unknown; days?: unknown };
    if (typeof config.stageId !== "string" || !config.stageId) {
      return { error: "A stage is required for this trigger." };
    }
    const stage = await db.pipelineStage.findUnique({
      where: { id: config.stageId },
      select: { phase: true },
    });
    if (!stage || stage.phase !== phase) {
      return { error: "The selected stage doesn't belong to this rule's phase." };
    }
    if (triggerType === "TIME_IN_STAGE") {
      if (typeof config.days !== "number" || !Number.isFinite(config.days) || config.days <= 0) {
        return { error: "Days must be a positive number." };
      }
    }
  } else if (triggerType === "FIELD_THRESHOLD") {
    if (phase !== "CLIENT") {
      return { error: "Field-threshold triggers are only available for Client-phase rules." };
    }
    const config = (triggerConfig ?? {}) as { field?: unknown; operator?: unknown; value?: unknown };
    if (config.field !== "annualPremium") {
      return { error: "Only Annual Premium is supported for this trigger." };
    }
    if (config.operator !== "gte" && config.operator !== "lte") {
      return { error: "Operator must be \"at least\" or \"at most\"." };
    }
    if (typeof config.value !== "number" || !Number.isFinite(config.value) || config.value < 0) {
      return { error: "A valid threshold amount is required." };
    }
  }
  // RECORD_CREATED has no config to validate.

  if ((actionType === "CREATE_TASK" || actionType === "ADD_TAG") && phase !== "LEAD") {
    return { error: "This action is only available for Lead-phase rules." };
  }

  if (actionType === "CREATE_TASK") {
    const config = (actionConfig ?? {}) as { title?: unknown; assignTo?: unknown };
    if (typeof config.title !== "string" || !config.title.trim()) {
      return { error: "A task title is required." };
    }
    if (config.assignTo !== "AGENT" && config.assignTo !== "MANAGER") {
      return { error: "Assign to must be Agent or Manager." };
    }
  } else if (actionType === "ADD_TAG") {
    const config = (actionConfig ?? {}) as { tag?: unknown };
    if (typeof config.tag !== "string" || !config.tag.trim()) {
      return { error: "A tag is required." };
    }
  } else if (actionType === "NOTIFY") {
    const config = (actionConfig ?? {}) as { target?: unknown; message?: unknown };
    if (config.target !== "AGENT" && config.target !== "MANAGER" && config.target !== "ADMIN") {
      return { error: "Notify target must be Agent, Manager, or Admin." };
    }
    if (typeof config.message !== "string" || !config.message.trim()) {
      return { error: "A notification message is required." };
    }
  }

  return { ok: true };
}
