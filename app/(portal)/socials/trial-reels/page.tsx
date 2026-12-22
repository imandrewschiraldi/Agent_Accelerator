import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsTrialReelLaboratory } from "@/components/portal/socials/SocialsTrialReelLaboratory";

export const dynamic = "force-dynamic";

export default function TrialReelLaboratoryPage() {
  return (
    <div>
      <SuiteHeading title="Trial Reel Laboratory" action={<PreviewPill />} />
      <SocialsTrialReelLaboratory />
    </div>
  );
}
