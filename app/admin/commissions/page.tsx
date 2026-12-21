import { Suspense } from "react";
import { CommissionsClient } from "@/components/admin/CommissionsClient";

export const dynamic = "force-dynamic";

export default function AdminCommissionsPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Commissions
      </h1>
      <Suspense>
        <CommissionsClient />
      </Suspense>
    </div>
  );
}
