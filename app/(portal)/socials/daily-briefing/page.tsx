import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsDailyBriefing } from "@/components/portal/socials/SocialsDailyBriefing";

export const dynamic = "force-dynamic";

export default function DailyBriefingPage() {
  return (
    <div>
      <SuiteHeading title="Daily Briefing" action={<PreviewPill />} />
      <SocialsDailyBriefing />
    </div>
  );
}
