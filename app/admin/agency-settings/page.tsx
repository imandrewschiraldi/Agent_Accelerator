import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AgencySettingsClient } from "@/components/admin/AgencySettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminAgencySettingsPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Agency Settings
      </h1>
      <Suspense>
        <AgencySettingsClient />
      </Suspense>
    </div>
  );
}
