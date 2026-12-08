import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import type { DealStage } from "@/lib/stages";

/** Opens a deal for a contact if it has none open. Returns the open deal id. */
export async function ensureDeal(contactId: string, stage: DealStage = "contacted", changedBy?: string) {
  const db = adminDb();
  const { data: open } = await db
    .from("deals")
    .select("id")
    .eq("contact_id", contactId)
    .not("stage", "in", "(funded,dead)")
    .maybeSingle();
  if (open) return open.id as string;
  const { data: c } = await db
    .from("contacts")
    .select("org_id, agent_id, monthly_revenue, time_in_business")
    .eq("id", contactId)
    .single();
  if (!c) return null;
  const { data: deal } = await db
    .from("deals")
    .insert({
      org_id: c.org_id,
      agent_id: c.agent_id,
      contact_id: contactId,
      stage,
      monthly_gross_revenue: c.monthly_revenue,
      time_in_business: c.time_in_business,
    })
    .select("id")
    .single();
  if (deal) {
    await db.from("deal_stage_history").insert({
      org_id: c.org_id, agent_id: c.agent_id, deal_id: deal.id, contact_id: contactId, from_stage: null, to_stage: stage,
      changed_by: changedBy ?? null,
    });
  }
  return (deal?.id as string) ?? null;
}

export async function touchDeal(contactId: string) {
  await adminDb()
    .from("deals")
    .update({ last_activity_at: new Date().toISOString() })
    .eq("contact_id", contactId)
    .not("stage", "in", "(funded,dead)");
}
