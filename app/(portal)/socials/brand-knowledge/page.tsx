import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsBrandKnowledge } from "@/components/portal/socials/SocialsBrandKnowledge";

export const dynamic = "force-dynamic";

export default function BrandKnowledgePage() {
  return (
    <div>
      <SuiteHeading title="Brand Knowledge" />
      <SocialsBrandKnowledge />
    </div>
  );
}
