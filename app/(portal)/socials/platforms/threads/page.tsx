import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsThreadsPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Grow" title="Threads" />
      <SocialsAnalyticsDashboard platform="threads" />
    </div>
  );
}
