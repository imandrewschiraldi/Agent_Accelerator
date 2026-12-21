import { OutboundLeadsGrid } from "@/components/portal/outbound/OutboundLeadsGrid";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundLeadsPage() {
  return (
    <div>
      <PageHeading slug="outbound-leads" alt="Outbound Leads" />
      <OutboundGate>
        <OutboundLeadsGrid />
      </OutboundGate>
    </div>
  );
}
