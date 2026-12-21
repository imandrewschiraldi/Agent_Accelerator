import { OutboundCampaigns } from "@/components/portal/outbound/OutboundCampaigns";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundCampaignsPage() {
  return (
    <div>
      <PageHeading slug="outbound-campaigns" alt="Campaigns" />
      <OutboundGate>
        <OutboundCampaigns />
      </OutboundGate>
    </div>
  );
}
