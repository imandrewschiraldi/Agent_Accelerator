import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { DAILY_BRIEFING_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function DailyBriefingPage() {
  return (
    <div>
      <SuiteHeading title="Daily Briefing" />
      <SocialsComingSoon {...DAILY_BRIEFING_COMING_SOON} />
    </div>
  );
}
