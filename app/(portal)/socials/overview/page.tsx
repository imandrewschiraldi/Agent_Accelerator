import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsOverviewPage() {
  return (
    <div>
      <PageHeading slug="socials-overview" alt="Socials" />
      <SocialsAnalyticsDashboard platform="all" />
    </div>
  );
}
