import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { TRIAL_REEL_LABORATORY_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function TrialReelLaboratoryPage() {
  return (
    <div>
      <SuiteHeading title="Trial Reel Laboratory" />
      <SocialsComingSoon {...TRIAL_REEL_LABORATORY_COMING_SOON} />
    </div>
  );
}
