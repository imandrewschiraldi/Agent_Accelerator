import { CompliancePanel } from "@/components/admin/CompliancePanel";

export const dynamic = "force-dynamic";

export default function AdminCompliancePage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Compliance
      </h1>
      <CompliancePanel />
    </div>
  );
}
