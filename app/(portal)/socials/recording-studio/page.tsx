import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { RECORDING_STUDIO_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function RecordingStudioPage() {
  return (
    <div>
      <SuiteHeading title="Recording Studio" />
      <SocialsComingSoon {...RECORDING_STUDIO_COMING_SOON} />
    </div>
  );
}
