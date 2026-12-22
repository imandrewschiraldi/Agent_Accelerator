import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAudienceIntelligence } from "@/components/portal/socials/SocialsAudienceIntelligence";

export const dynamic = "force-dynamic";

export default function AudienceIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Audience Intelligence" />
      <SocialsAudienceIntelligence />
    </div>
  );
}
