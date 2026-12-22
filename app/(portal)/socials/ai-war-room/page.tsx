import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { AI_WAR_ROOM_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function AiWarRoomPage() {
  return (
    <div>
      <SuiteHeading title="AI War Room" />
      <SocialsComingSoon {...AI_WAR_ROOM_COMING_SOON} />
    </div>
  );
}
