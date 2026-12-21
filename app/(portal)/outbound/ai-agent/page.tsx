import { OutboundAiAgentSettings } from "@/components/portal/outbound/OutboundAiAgentSettings";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundAiAgentPage() {
  return (
    <div>
      <PageHeading slug="outbound-ai-agent" alt="AI Agents" />
      <OutboundGate>
        <OutboundAiAgentSettings />
      </OutboundGate>
    </div>
  );
}
