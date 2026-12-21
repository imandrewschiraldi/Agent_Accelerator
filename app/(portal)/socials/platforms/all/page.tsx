import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsAllPlatformsPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Grow" title="Analytics" />
      <SocialsAnalyticsDashboard platform="all" />
    </div>
  );
}
