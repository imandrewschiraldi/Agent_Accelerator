import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PipelineSettingsClient } from "@/components/admin/PipelineSettingsClient";

export const dynamic = "force-dynamic";

export default async function AdminPipelineSettingsPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Pipeline Settings
      </h1>
      <Suspense>
        <PipelineSettingsClient />
      </Suspense>
    </div>
  );
}
