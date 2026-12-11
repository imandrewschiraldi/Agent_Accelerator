import { OutboundManage } from "@/components/portal/outbound/OutboundManage";

export const dynamic = "force-dynamic";

export default function OutboundManagePage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">Manage</h1>
      <OutboundManage />
    </div>
  );
}
