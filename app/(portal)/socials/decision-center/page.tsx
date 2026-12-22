import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsDecisionCenter } from "@/components/portal/socials/SocialsDecisionCenter";

export const dynamic = "force-dynamic";

export default function DecisionCenterPage() {
  return (
    <div>
      <SuiteHeading title="Decision Center" action={<PreviewPill />} />
      <SocialsDecisionCenter />
    </div>
  );
}
