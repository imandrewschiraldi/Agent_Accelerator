import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { DECISION_CENTER_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function DecisionCenterPage() {
  return (
    <div>
      <SuiteHeading title="Decision Center" />
      <SocialsComingSoon {...DECISION_CENTER_COMING_SOON} />
    </div>
  );
}
