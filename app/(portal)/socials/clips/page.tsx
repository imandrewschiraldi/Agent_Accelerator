import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsClips } from "@/components/portal/socials/SocialsClips";

export const dynamic = "force-dynamic";

export default function SocialsClipsPage() {
  return (
    <div>
      <PageHeading slug="socials-clips" alt="Clips" />
      <SocialsClips />
    </div>
  );
}
