import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsProductionCommandCenter } from "@/components/portal/socials/SocialsProductionCommandCenter";

export const dynamic = "force-dynamic";

export default function ProductionCommandCenterPage() {
  return (
    <div>
      <SuiteHeading title="Production Command Center" action={<PreviewPill />} />
      <SocialsProductionCommandCenter />
    </div>
  );
}
