import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAiWarRoom } from "@/components/portal/socials/SocialsAiWarRoom";

export const dynamic = "force-dynamic";

export default function AiWarRoomPage() {
  return (
    <div>
      <SuiteHeading title="AI War Room" />
      <SocialsAiWarRoom />
    </div>
  );
}
