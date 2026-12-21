import { OutboundManage } from "@/components/portal/outbound/OutboundManage";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { SuiteHeading } from "@/components/portal/SuiteHeading";

export const dynamic = "force-dynamic";

export default function OutboundManagePage() {
  return (
    <div>
      <SuiteHeading eyebrow="Settings" title="Manage" />
      <OutboundGate>
        <OutboundManage />
      </OutboundGate>
    </div>
  );
}
