import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsXPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Platforms" title="X (Twitter)" />
      <SocialsAnalyticsDashboard platform="x" />
    </div>
  );
}
