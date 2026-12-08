import Link from "next/link";
import { requireAgent } from "@/lib/session";
import { CampaignBuilder } from "@/components/CampaignBuilder";
import { Flash, PageHeader } from "@/components/ui";
import { builderProps } from "../builder-data";

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const sp = await searchParams;
  const props = await builderProps(supabase, agent, org);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="New campaign"
        subtitle="Nothing sends outside the hours you pick, in each lead's own time zone."
        actions={<Link href="/campaigns" className="text-sm text-muted hover:underline">Cancel</Link>}
      />
      <Flash ok={sp.ok} error={sp.error} />
      <CampaignBuilder {...props} />
    </div>
  );
}
