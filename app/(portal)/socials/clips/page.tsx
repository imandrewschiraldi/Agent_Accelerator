import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsClips } from "@/components/portal/socials/SocialsClips";

export const dynamic = "force-dynamic";

export default function SocialsClipsPage() {
  return (
    <div>
      <SuiteHeading
        eyebrow="Create"
        title="AI Clips Studio"
        subtitle="Drop in one long-form video — get dozens of ready-to-post, auto-captioned clips."
      />
      <SocialsClips />
    </div>
  );
}
