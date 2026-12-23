import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { CarrierResourcesPanel } from "@/components/admin/CarrierResourcesPanel";

export const dynamic = "force-dynamic";

export default async function CarrierResourcesAdminPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <h1 className="mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">Carrier Resources</h1>
      <CarrierResourcesPanel />
    </div>
  );
}
