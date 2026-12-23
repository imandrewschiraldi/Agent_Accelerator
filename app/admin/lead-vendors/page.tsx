import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { LeadVendorsAdminPanel } from "@/components/admin/LeadVendorsAdminPanel";

export const dynamic = "force-dynamic";

export default async function AdminLeadVendorsPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Lead Vendors
      </h1>
      <LeadVendorsAdminPanel />
    </div>
  );
}
