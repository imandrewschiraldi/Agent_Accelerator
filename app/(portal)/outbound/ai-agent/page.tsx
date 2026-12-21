import { OutboundAiAgentSettings } from "@/components/portal/outbound/OutboundAiAgentSettings";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { SuiteHeading } from "@/components/portal/SuiteHeading";

export const dynamic = "force-dynamic";

export default function OutboundAiAgentPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Campaigns" title="AI Agent" />
      <OutboundGate>
        <OutboundAiAgentSettings />
      </OutboundGate>
    </div>
  );
}
