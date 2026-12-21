import { Plus } from "lucide-react";
import { OutboundLeadsGrid } from "@/components/portal/outbound/OutboundLeadsGrid";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { SuiteHeading } from "@/components/portal/SuiteHeading";

export const dynamic = "force-dynamic";

export default function OutboundLeadsPage() {
  return (
    <div>
      <SuiteHeading
        eyebrow="Work"
        title="Leads"
        action={
          <button className="btn btn-primary" type="button">
            <Plus width={13} height={13} />
            Import leads
          </button>
        }
      />
      <OutboundGate>
        <OutboundLeadsGrid />
      </OutboundGate>
    </div>
  );
}
