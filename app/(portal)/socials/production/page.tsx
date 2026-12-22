import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { PRODUCTION_COMMAND_CENTER_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function ProductionCommandCenterPage() {
  return (
    <div>
      <SuiteHeading title="Production Command Center" />
      <SocialsComingSoon {...PRODUCTION_COMMAND_CENTER_COMING_SOON} />
    </div>
  );
}
