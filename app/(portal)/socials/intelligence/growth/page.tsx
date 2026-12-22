import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsGrowthIntelligence } from "@/components/portal/socials/SocialsGrowthIntelligence";

export const dynamic = "force-dynamic";

export default function GrowthIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Growth Intelligence" action={<PreviewPill />} />
      <SocialsGrowthIntelligence />
    </div>
  );
}
