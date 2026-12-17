import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComposer } from "@/components/portal/socials/SocialsComposer";

export const dynamic = "force-dynamic";

export default function SocialsComposerPage() {
  return (
    <div>
      <PageHeading slug="socials-composer" alt="Composer" />
      <SocialsComposer />
    </div>
  );
}
