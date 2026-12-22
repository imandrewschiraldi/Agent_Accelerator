import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { AUDIENCE_INTELLIGENCE_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function AudienceIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Audience Intelligence" />
      <SocialsComingSoon {...AUDIENCE_INTELLIGENCE_COMING_SOON} />
    </div>
  );
}
