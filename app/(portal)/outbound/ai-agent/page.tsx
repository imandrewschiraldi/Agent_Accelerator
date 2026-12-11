import { OutboundAiAgentSettings } from "@/components/portal/outbound/OutboundAiAgentSettings";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundAiAgentPage() {
  return (
    <div>
      <PageHeading slug="outbound-ai-agent" alt="AI Agents" />
      <OutboundAiAgentSettings />
    </div>
  );
}
