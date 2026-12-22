import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsGrowthIntelligence } from "@/components/portal/socials/SocialsGrowthIntelligence";

export const dynamic = "force-dynamic";

export default function GrowthIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Growth Intelligence" />
      <SocialsGrowthIntelligence />
    </div>
  );
}
