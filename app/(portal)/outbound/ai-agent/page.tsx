import { OutboundAiAgentSettings } from "@/components/portal/outbound/OutboundAiAgentSettings";

export const dynamic = "force-dynamic";

export default function OutboundAiAgentPage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">AI Agent</h1>
      <OutboundAiAgentSettings />
    </div>
  );
}
