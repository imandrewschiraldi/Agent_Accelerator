import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ImportLeadsPanel } from "@/components/admin/ImportLeadsPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default async function ImportLeadsPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div className="max-w-2xl">
      <PageHeading slug="import-leads" alt="Import Leads" />
      <ImportLeadsPanel />
    </div>
  );
}
