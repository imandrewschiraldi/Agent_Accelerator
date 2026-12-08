import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Campaign, CampaignStep } from "@/lib/types";

export interface CampaignRow {
  campaign: Campaign;
  steps: CampaignStep[];
  enrolled: number;
  reached: number;
  followupsSent: number;
  followupsToGo: number;
  replies: number;
  interested: number;
  booked: number;
  optedOut: number;
}

type Count = PromiseLike<{ count: number | null }>;
const n = async (q: Count) => (await q).count ?? 0;

/** Funnel numbers for each campaign, counting leads enrolled since `since` (or all time). */
export async function campaignRows(supabase: SupabaseClient, campaigns: Campaign[], steps: CampaignStep[], since: string | null): Promise<CampaignRow[]> {
  return Promise.all(
    campaigns.map(async (campaign) => {
      const own = steps.filter((s) => s.campaign_id === campaign.id).sort((a, b) => a.step_order - b.step_order);
      const followIds = own.slice(1).map((s) => s.id);
      const enr = () => {
        const q = supabase.from("campaign_enrollments").select("id", { count: "exact", head: true }).eq("campaign_id", campaign.id);
        return since ? q.gte("enrolled_at", since) : q;
      };
      const tagged = (tags: string[]) => {
        const q = supabase
          .from("campaign_enrollments")
          .select("id, contacts!inner(sentiment_tag)", { count: "exact", head: true })
          .eq("campaign_id", campaign.id)
          .in("contacts.sentiment_tag", tags);
        return since ? q.gte("enrolled_at", since) : q;
      };
      const queue = (status: string) => {
        const q = supabase.from("outbound_queue").select("id", { count: "exact", head: true }).in("step_id", followIds).eq("status", status);
        return since ? q.gte("created_at", since) : q;
      };
      const [enrolled, reached, replies, optedOut, interested, booked, followupsSent, followupsToGo] = await Promise.all([
        n(enr()),
        n(enr().gte("current_step", 1)),
        n(enr().in("stop_reason", ["replied", "booked"])),
        n(enr().eq("stop_reason", "opted_out")),
        n(tagged(["positive", "interested"])),
        n(tagged(["booked"])),
        followIds.length ? n(queue("sent")) : 0,
        followIds.length ? n(queue("pending")) : 0,
      ]);
      return { campaign, steps: own, enrolled, reached, followupsSent, followupsToGo, replies, interested, booked, optedOut };
    }),
  );
}

export interface VariantResult {
  label: string;
  text: string;
  sent: number;
  replied: number;
}

/** A/B results for a step: texts sent and how many of those leads replied, per version. */
export async function variantResults(supabase: SupabaseClient, step: CampaignStep): Promise<VariantResult[]> {
  const versions = [step.message_template, ...(step.variants ?? [])];
  if (versions.length < 2) return [];
  const { data: sent } = await supabase.from("outbound_queue").select("contact_id, variant").eq("step_id", step.id).eq("status", "sent").limit(20000);
  const ids = [...new Set((sent ?? []).map((r) => r.contact_id as string))];
  const replied = new Set<string>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await supabase.from("contacts").select("id").in("id", ids.slice(i, i + 300)).not("last_inbound_at", "is", null);
    for (const r of data ?? []) replied.add(r.id as string);
  }
  return versions.map((text, v) => {
    const rows = (sent ?? []).filter((r) => (r.variant ?? 0) === v);
    return { label: String.fromCharCode(65 + v), text, sent: rows.length, replied: rows.filter((r) => replied.has(r.contact_id as string)).length };
  });
}
