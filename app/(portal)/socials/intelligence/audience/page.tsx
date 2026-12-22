import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsAudienceIntelligence } from "@/components/portal/socials/SocialsAudienceIntelligence";

export const dynamic = "force-dynamic";

export default function AudienceIntelligencePage() {
  return (
    <div>
      <SuiteHeading title="Audience Intelligence" action={<PreviewPill />} />
      <SocialsAudienceIntelligence />
    </div>
  );
}
