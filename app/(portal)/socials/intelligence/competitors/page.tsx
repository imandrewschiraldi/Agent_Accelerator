import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { COMPETITORS_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function CompetitorsPage() {
  return (
    <div>
      <SuiteHeading title="Competitors" />
      <SocialsComingSoon {...COMPETITORS_COMING_SOON} />
    </div>
  );
}
