import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsRecordingStudio } from "@/components/portal/socials/SocialsRecordingStudio";

export const dynamic = "force-dynamic";

export default function RecordingStudioPage() {
  return (
    <div>
      <SuiteHeading title="Recording Studio" action={<PreviewPill />} />
      <SocialsRecordingStudio />
    </div>
  );
}
