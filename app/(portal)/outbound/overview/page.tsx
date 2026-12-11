import { OutboundOverview } from "@/components/portal/outbound/OutboundOverview";

export const dynamic = "force-dynamic";

export default function OutboundOverviewPage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">
        Outbound Suite
      </h1>
      <OutboundOverview />
    </div>
  );
}
