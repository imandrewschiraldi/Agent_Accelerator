import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsAllPlatformsPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-all" alt="All Platforms" />
      <SocialsAnalyticsDashboard platform="all" />
    </div>
  );
}
