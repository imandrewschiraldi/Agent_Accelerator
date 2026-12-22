import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { BRAND_KNOWLEDGE_COMING_SOON } from "@/components/portal/socials/socialsComingSoonContent";

export const dynamic = "force-dynamic";

export default function BrandKnowledgePage() {
  return (
    <div>
      <SuiteHeading title="Brand Knowledge" />
      <SocialsComingSoon {...BRAND_KNOWLEDGE_COMING_SOON} />
    </div>
  );
}
