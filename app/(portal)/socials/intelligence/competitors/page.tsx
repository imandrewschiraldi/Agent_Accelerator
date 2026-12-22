import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsCompetitors } from "@/components/portal/socials/SocialsCompetitors";

export const dynamic = "force-dynamic";

export default function CompetitorsPage() {
  return (
    <div>
      <SuiteHeading title="Competitors" action={<PreviewPill />} />
      <SocialsCompetitors />
    </div>
  );
}
