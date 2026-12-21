import { OutboundOverview } from "@/components/portal/outbound/OutboundOverview";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundOverviewPage() {
  return (
    <div>
      <PageHeading slug="outbound-overview" alt="Outbound Suite" />
      <OutboundGate>
        <OutboundOverview />
      </OutboundGate>
    </div>
  );
}
