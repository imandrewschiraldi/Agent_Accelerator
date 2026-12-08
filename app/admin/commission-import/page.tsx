import { CommissionImportPanel } from "@/components/admin/CommissionImportPanel";

export const dynamic = "force-dynamic";

export default function AdminCommissionImportPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Commission Import
      </h1>
      <CommissionImportPanel />
    </div>
  );
}
