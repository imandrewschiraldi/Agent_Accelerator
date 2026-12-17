import { Suspense } from "react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsConnections } from "@/components/portal/socials/SocialsConnections";

export const dynamic = "force-dynamic";

export default function SocialsConnectionsPage() {
  return (
    <div>
      <PageHeading slug="socials-connections" alt="Connections" />
      <Suspense>
        <SocialsConnections />
      </Suspense>
    </div>
  );
}
