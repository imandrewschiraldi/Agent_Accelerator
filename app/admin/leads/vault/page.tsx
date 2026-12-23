import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { VaultAdminPanel } from "@/components/admin/VaultAdminPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default async function VaultAdminPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <PageHeading slug="lead-vault" alt="Lead Vault" />
      <VaultAdminPanel />
    </div>
  );
}
