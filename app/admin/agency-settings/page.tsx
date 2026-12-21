import { Suspense } from "react";
import { AgencySettingsClient } from "@/components/admin/AgencySettingsClient";

export const dynamic = "force-dynamic";

export default function AdminAgencySettingsPage() {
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
