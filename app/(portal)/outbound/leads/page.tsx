import { OutboundLeadsGrid } from "@/components/portal/outbound/OutboundLeadsGrid";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundLeadsPage() {
  return (
    <div>
      <PageHeading slug="outbound-leads" alt="Outbound Leads" />
      <OutboundLeadsGrid />
    </div>
  );
}
