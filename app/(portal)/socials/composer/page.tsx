import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComposer } from "@/components/portal/socials/SocialsComposer";

export const dynamic = "force-dynamic";

export default function SocialsComposerPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Create" title="Composer" />
      <SocialsComposer />
    </div>
  );
}
