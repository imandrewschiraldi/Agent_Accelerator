import type { AutomationActionType, AutomationTriggerType, PipelinePhase } from "@prisma/client";

/** The At-Risk/Chargeback automation set the agency asked for, expressed as
 *  ordinary AutomationRule rows on the existing admin-configurable engine
 *  (lib/automationEngine.ts) — no new trigger/action types needed, since
 *  STAGE_ENTERED + TIME_IN_STAGE + NOTIFY already cover exactly this.
 *  `stageName` is resolved to a real CLIENT-phase PipelineStage id at seed
 *  time (see /api/admin/automations/seed-suggested) rather than baked in
 *  here, since stage ids differ per environment. "Submitted" stands in for
 *  "Pending Requirements" — the stage a policy sits in between being
 *  written and actually issued — since that's the real stage name this
 *  account's pipeline uses for that state. */
export const SUGGESTED_AUTOMATIONS: {
  name: string;
  phase: PipelinePhase;
  stageName: string;
  triggerType: AutomationTriggerType;
  days?: number;
  actionType: AutomationActionType;
  target: "AGENT" | "MANAGER" | "ADMIN";
  message: string;
}[] = [
  {
    name: "At Risk — Agent Alert",
    phase: "CLIENT",
    stageName: "At Risk",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "AGENT",
    message: "{name} has moved to At Risk — reach out before this policy lapses or charges back.",
  },
  {
    name: "At Risk — Manager Alert",
    phase: "CLIENT",
    stageName: "At Risk",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "MANAGER",
    message: "{name}'s policy has moved to At Risk — check in with your agent.",
  },
  {
    name: "At Risk — Admin Alert",
    phase: "CLIENT",
    stageName: "At Risk",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "ADMIN",
    message: "{name}'s policy has moved to At Risk.",
  },
  {
    name: "Chargeback — Agent Alert",
    phase: "CLIENT",
    stageName: "Chargeback",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "AGENT",
    message: "{name}'s policy has charged back.",
  },
  {
    name: "Chargeback — Manager Alert",
    phase: "CLIENT",
    stageName: "Chargeback",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "MANAGER",
    message: "{name}'s policy has charged back — review with your agent.",
  },
  {
    name: "Chargeback — Admin Alert",
    phase: "CLIENT",
    stageName: "Chargeback",
    triggerType: "STAGE_ENTERED",
    actionType: "NOTIFY",
    target: "ADMIN",
    message: "{name}'s policy has charged back.",
  },
  {
    name: "Pending Requirements — 48hr Nudge",
    phase: "CLIENT",
    stageName: "Submitted",
    triggerType: "TIME_IN_STAGE",
    days: 2,
    actionType: "NOTIFY",
    target: "AGENT",
    message: "{name} has been sitting in Submitted for 48+ hours — check on outstanding requirements.",
  },
  {
    name: "Pending Requirements — 7 Day Escalation",
    phase: "CLIENT",
    stageName: "Submitted",
    triggerType: "TIME_IN_STAGE",
    days: 7,
    actionType: "NOTIFY",
    target: "MANAGER",
    message: "{name} has been sitting in Submitted for 7+ days with no movement — check in with your agent.",
  },
];
