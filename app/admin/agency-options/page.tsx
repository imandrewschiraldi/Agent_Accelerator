import { AgencyOptionsPanel } from "@/components/admin/AgencyOptionsPanel";

export const dynamic = "force-dynamic";

export default function AdminAgencyOptionsPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Tags & Lead Types
      </h1>
      <AgencyOptionsPanel />
    </div>
  );
}
