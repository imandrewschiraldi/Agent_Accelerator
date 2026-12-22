import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { GROWTH_INTELLIGENCE_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function GrowthIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Growth Intelligence" />
      <SocialsComingSoon {...GROWTH_INTELLIGENCE_COMING_SOON} />
    </div>
  );
}
