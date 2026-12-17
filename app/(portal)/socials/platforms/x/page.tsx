import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsXPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-x" alt="X (Twitter)" />
      <SocialsAnalyticsDashboard platform="x" />
    </div>
  );
}
