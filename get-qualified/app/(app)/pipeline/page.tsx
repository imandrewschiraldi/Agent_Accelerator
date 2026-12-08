import { requireAgent } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { PipelineBoard, type BoardDeal } from "@/components/PipelineBoard";
import { ago, commission, money } from "@/lib/format";
import type { DealStage } from "@/lib/stages";

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ agent?: string }> }) {
  const { supabase, agent } = await requireAgent();
  const { agent: agentFilter } = await searchParams;
  let q = supabase
    .from("deals")
    .select("id, contact_id, agent_id, stage, amount_requested, commission_points, last_activity_at, contacts(business_name, owner_name), agents!deals_agent_id_fkey(full_name)")
    .order("last_activity_at", { ascending: false })
    .limit(1000);
  if (agentFilter) q = q.eq("agent_id", agentFilter);
  const { data } = await q;

  const deals: BoardDeal[] = (data ?? []).map((d) => {
    const c = (Array.isArray(d.contacts) ? d.contacts[0] : d.contacts) as { business_name?: string; owner_name?: string } | null;
    const a = (Array.isArray(d.agents) ? d.agents[0] : d.agents) as { full_name?: string } | null;
    return {
      id: d.id as string,
      contactId: d.contact_id as string,
      business: c?.business_name || c?.owner_name || "(no name)",
      owner: c?.owner_name ?? "",
      stage: d.stage as DealStage,
      amount: d.amount_requested === null ? null : Number(d.amount_requested),
      commission: commission(d.amount_requested, d.commission_points),
      lastActivity: ago(d.last_activity_at as string),
      agentName: a?.full_name,
    };
  });
  const open = deals.filter((d) => d.stage !== "funded" && d.stage !== "dead");

  return (
    <>
      <PageHeader
        title="Deal pipeline"
        subtitle={`${open.length} open deals · ${money(open.reduce((s, d) => s + (d.amount ?? 0), 0))} requested · ${money(open.reduce((s, d) => s + d.commission, 0))} est. commission. Drag cards between stages.`}
      />
      <PipelineBoard deals={deals} showAgent={agent.role === "admin"} />
    </>
  );
}
