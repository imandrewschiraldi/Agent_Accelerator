import { QuickLinksAdminPanel } from "@/components/admin/QuickLinksAdminPanel";

export const dynamic = "force-dynamic";

export default function AdminQuickLinksPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Quick Links
      </h1>
      <QuickLinksAdminPanel />
    </div>
  );
}
