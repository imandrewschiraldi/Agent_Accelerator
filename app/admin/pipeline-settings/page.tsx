import { Suspense } from "react";
import { PipelineSettingsClient } from "@/components/admin/PipelineSettingsClient";

export const dynamic = "force-dynamic";

export default function AdminPipelineSettingsPage() {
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
