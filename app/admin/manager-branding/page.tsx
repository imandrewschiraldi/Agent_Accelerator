import { ManagerBrandingAdminPanel } from "@/components/admin/ManagerBrandingAdminPanel";

export const dynamic = "force-dynamic";

export default function AdminManagerBrandingPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Manager Branding
      </h1>
      <ManagerBrandingAdminPanel />
    </div>
  );
}
