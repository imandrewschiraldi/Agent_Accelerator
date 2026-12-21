import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsInstagramPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Grow" title="Instagram" />
      <SocialsAnalyticsDashboard platform="instagram" />
    </div>
  );
}
