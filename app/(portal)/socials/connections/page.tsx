import { Suspense } from "react";
import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsConnections } from "@/components/portal/socials/SocialsConnections";

export const dynamic = "force-dynamic";

export default function SocialsConnectionsPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Socials" title="Connections" />
      <Suspense>
        <SocialsConnections />
      </Suspense>
    </div>
  );
}
