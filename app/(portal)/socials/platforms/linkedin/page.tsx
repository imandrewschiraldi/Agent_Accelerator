import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsLinkedInPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Platforms" title="LinkedIn" />
      <SocialsAnalyticsDashboard platform="linkedin" />
    </div>
  );
}
