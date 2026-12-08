import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { STAGES, STAGE_LABELS, type DealStage } from "@/lib/stages";
import { ensureDeal } from "@/lib/deals";
import { zonedTime } from "@/lib/time";
import type { Facts } from "@/lib/ai";
import type { Agent } from "@/lib/types";

// What the AI may change on its own. Every write here is cautious:
// it only fills empty fields, only moves deals forward (and never past
// Statements Requested), and never touches a deal a person closed.

type AgentSwitches = Pick<Agent, "id" | "org_id" | "ai_fill_fields" | "ai_move_stages" | "ai_create_tasks">;

export async function alert(orgId: string, agentId: string, contactId: string | null, kind: string, message: string) {
  await adminDb().from("alerts").insert({ org_id: orgId, agent_id: agentId, contact_id: contactId, kind, message });
}

async function openDeal(contactId: string) {
  const { data } = await adminDb()
    .from("deals")
    .select("id, org_id, agent_id, stage, amount_requested, monthly_gross_revenue, time_in_business, use_of_funds, credit_score, existing_positions, avg_daily_balance, nsf_count, ai_filled")
    .eq("contact_id", contactId)
    .not("stage", "in", "(funded,dead)")
    .maybeSingle();
  return data;
}

const clean = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null);

/** Saves facts the prospect gave into empty fields on the contact and their open deal. Returns the labels it filled. */
export async function applyFacts(contactId: string, facts: Facts, agent: AgentSwitches): Promise<string[]> {
  if (!agent.ai_fill_fields) return [];
  const db = adminDb();
  const filled: string[] = [];

  const { data: contact } = await db.from("contacts").select("monthly_revenue, time_in_business").eq("id", contactId).single();
  const contactPatch: Record<string, unknown> = {};
  if (contact && contact.monthly_revenue == null && clean(facts.monthly_revenue)) contactPatch.monthly_revenue = clean(facts.monthly_revenue);
  if (contact && !contact.time_in_business && facts.time_in_business) contactPatch.time_in_business = facts.time_in_business.slice(0, 80);
  if (Object.keys(contactPatch).length) await db.from("contacts").update(contactPatch).eq("id", contactId);

  const deal = await openDeal(contactId);
  if (!deal) return Object.keys(contactPatch).length ? ["revenue / time in business on the contact"] : [];
  const patch: Record<string, unknown> = {};
  const set = (col: string, label: string, value: unknown) => {
    if (value == null || value === "") return;
    if ((deal as Record<string, unknown>)[col] != null && (deal as Record<string, unknown>)[col] !== "") return;
    patch[col] = value;
    filled.push(label);
  };
  set("monthly_gross_revenue", "monthly revenue", clean(facts.monthly_revenue));
  set("amount_requested", "amount requested", clean(facts.amount_requested));
  set("time_in_business", "time in business", facts.time_in_business?.slice(0, 80) ?? null);
  set("use_of_funds", "use of funds", facts.use_of_funds?.slice(0, 300) ?? null);
  const score = clean(facts.credit_score);
  set("credit_score", "credit score", score && score >= 300 && score <= 850 ? score : null);
  const positions = typeof facts.existing_positions === "number" && facts.existing_positions >= 0 ? Math.round(facts.existing_positions) : null;
  set("existing_positions", "existing positions", positions);
  if (Object.keys(patch).length) {
    const cols = Object.keys(patch);
    await db
      .from("deals")
      .update({ ...patch, ai_filled: [...new Set([...(deal.ai_filled ?? []), ...cols])] })
      .eq("id", deal.id);
  }
  return filled;
}

/** Moves the open deal forward to `to` if it's behind it. Automatic moves stop at Statements Requested. */
export async function advanceDeal(contactId: string, to: DealStage, agent: AgentSwitches): Promise<boolean> {
  if (!agent.ai_move_stages) return false;
  const AUTO_MAX = STAGES.indexOf("statements_requested");
  if (STAGES.indexOf(to) > AUTO_MAX) return false;
  await ensureDeal(contactId, "contacted");
  const deal = await openDeal(contactId);
  if (!deal || STAGES.indexOf(deal.stage as DealStage) >= STAGES.indexOf(to)) return false;
  const db = adminDb();
  const now = new Date().toISOString();
  await db.from("deals").update({ stage: to, stage_changed_at: now, last_activity_at: now }).eq("id", deal.id).eq("stage", deal.stage);
  await db.from("deal_stage_history").insert({
    org_id: deal.org_id, agent_id: deal.agent_id, deal_id: deal.id, contact_id: contactId,
    from_stage: deal.stage, to_stage: to, changed_by: null,
  });
  return true;
}

/** Turns "call me Tuesday after 3" into a task with a reminder. */
export async function createCallbackTask(
  contactId: string,
  callback: { at_local: string; note: string } | null,
  timeZone: string,
  agent: AgentSwitches,
): Promise<Date | null> {
  if (!agent.ai_create_tasks || !callback) return null;
  const m = callback.at_local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const due = zonedTime(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), timeZone);
  // Ignore anything in the past or absurdly far out.
  if (Number.isNaN(due.getTime()) || due.getTime() < Date.now() - 3600_000 || due.getTime() > Date.now() + 90 * 86400_000) return null;
  const db = adminDb();
  const deal = await openDeal(contactId);
  // Same callback twice (e.g. the lead repeats it) makes one task.
  const { data: dup } = await db
    .from("tasks")
    .select("id")
    .eq("contact_id", contactId)
    .is("done_at", null)
    .gte("due_at", new Date(due.getTime() - 30 * 60_000).toISOString())
    .lte("due_at", new Date(due.getTime() + 30 * 60_000).toISOString())
    .maybeSingle();
  if (dup) return due;
  await db.from("tasks").insert({
    org_id: agent.org_id,
    agent_id: agent.id,
    contact_id: contactId,
    deal_id: deal?.id ?? null,
    title: `${callback.note.slice(0, 140) || "Call back"} (AI)`,
    due_at: due.toISOString(),
  });
  return due;
}

/** Bank statements arrived (uploaded or texted): move the deal up and tell the agent to submit. */
export async function onStatementsReceived(contactId: string, agent: AgentSwitches, businessName: string) {
  if (!agent.ai_move_stages) return;
  await advanceDeal(contactId, "statements_requested", agent);
  const deal = await openDeal(contactId);
  if (!deal || deal.stage !== "statements_requested") return;
  const db = adminDb();
  const title = "Statements in: review and submit to lenders (AI)";
  const { data: existing } = await db.from("tasks").select("id").eq("deal_id", deal.id).eq("title", title).maybeSingle();
  if (existing) return;
  await db.from("tasks").insert({
    org_id: agent.org_id, agent_id: agent.id, contact_id: contactId, deal_id: deal.id, title,
    due_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
  });
  await alert(agent.org_id, agent.id, contactId, "statements", `${businessName || "A lead"}: bank statements received. Check the numbers and submit to lenders.`);
}

/** One line for the timeline/alerts describing what the AI did, or null. */
export function describeChanges(parts: { filled: string[]; moved?: DealStage | null; callback?: Date | null; timeZone: string }) {
  const out: string[] = [];
  if (parts.filled.length) out.push(`filled ${parts.filled.join(", ")}`);
  if (parts.moved) out.push(`moved the deal to ${STAGE_LABELS[parts.moved]}`);
  if (parts.callback) {
    out.push(
      `added a callback for ${new Intl.DateTimeFormat("en-US", { timeZone: parts.timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(parts.callback)}`,
    );
  }
  return out.length ? `AI ${out.join("; ")}.` : null;
}

