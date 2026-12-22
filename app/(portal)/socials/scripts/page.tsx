import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsScriptLibrary } from "@/components/portal/socials/SocialsScriptLibrary";

export const dynamic = "force-dynamic";

export default function ScriptLibraryPage() {
  return (
    <div>
      <SuiteHeading title="Script Library" action={<PreviewPill />} />
      <SocialsScriptLibrary />
    </div>
  );
}
