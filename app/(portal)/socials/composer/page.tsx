import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComposer } from "@/components/portal/socials/SocialsComposer";

export const dynamic = "force-dynamic";

export default function SocialsComposerPage() {
  return (
    <div>
      <SuiteHeading title="Composer" />
      <SocialsComposer />
    </div>
  );
}
