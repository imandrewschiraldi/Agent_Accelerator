import { OutboundManage } from "@/components/portal/outbound/OutboundManage";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundManagePage() {
  return (
    <div>
      <PageHeading slug="outbound-manage" alt="Manage" />
      <OutboundGate>
        <OutboundManage />
      </OutboundGate>
    </div>
  );
}
