import { OutboundLeadsGrid } from "@/components/portal/outbound/OutboundLeadsGrid";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { SuiteHeading } from "@/components/portal/SuiteHeading";

export const dynamic = "force-dynamic";

export default function OutboundLeadsPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Work" title="Leads" />
      <OutboundGate>
        <OutboundLeadsGrid />
      </OutboundGate>
    </div>
  );
}
