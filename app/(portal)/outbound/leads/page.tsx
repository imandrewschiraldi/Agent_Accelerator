import { OutboundLeadsGrid } from "@/components/portal/outbound/OutboundLeadsGrid";

export const dynamic = "force-dynamic";

export default function OutboundLeadsPage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">
        Outbound Leads
      </h1>
      <OutboundLeadsGrid />
    </div>
  );
}
