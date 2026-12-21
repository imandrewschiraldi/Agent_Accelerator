import { OutboundCampaigns } from "@/components/portal/outbound/OutboundCampaigns";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { SuiteHeading } from "@/components/portal/SuiteHeading";

export const dynamic = "force-dynamic";

export default function OutboundCampaignsPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Campaigns" title="Campaigns" />
      <OutboundGate>
        <OutboundCampaigns />
      </OutboundGate>
    </div>
  );
}
