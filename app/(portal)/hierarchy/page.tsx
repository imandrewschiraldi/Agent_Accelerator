import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { HierarchyPanel } from "@/components/portal/HierarchyPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default async function HierarchyPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <PageHeading slug="hierarchy" alt="Hierarchy" />
      <HierarchyPanel />
    </div>
  );
}
