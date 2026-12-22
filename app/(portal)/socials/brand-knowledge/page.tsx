import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";
import { SocialsBrandKnowledge } from "@/components/portal/socials/SocialsBrandKnowledge";

export const dynamic = "force-dynamic";

export default function BrandKnowledgePage() {
  return (
    <div>
      <SuiteHeading title="Brand Knowledge" action={<PreviewPill />} />
      <SocialsBrandKnowledge />
    </div>
  );
}
