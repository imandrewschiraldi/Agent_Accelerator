import { OutboundCampaigns } from "@/components/portal/outbound/OutboundCampaigns";

export const dynamic = "force-dynamic";

export default function OutboundCampaignsPage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">Campaigns</h1>
      <OutboundCampaigns />
    </div>
  );
}
