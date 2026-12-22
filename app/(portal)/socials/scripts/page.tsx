import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { SCRIPT_LIBRARY_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function ScriptLibraryPage() {
  return (
    <div>
      <SuiteHeading title="Script Library" />
      <SocialsComingSoon {...SCRIPT_LIBRARY_COMING_SOON} />
    </div>
  );
}
