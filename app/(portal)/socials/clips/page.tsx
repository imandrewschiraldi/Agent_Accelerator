import { Scissors } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsClipsPage() {
  return (
    <div>
      <PageHeading slug="socials-clips" alt="Clips" />
      <SocialsComingSoon
        icon={Scissors}
        title="Turn long-form into short-form, automatically"
        description="Upload a long recording and let AI find the best moments, caption them, and cut them into ready-to-post clips."
        bullets={[
          "Upload a long-form video",
          "AI picks out the highlight-worthy moments",
          "Auto-captioned, vertical-ready clips",
          "Send a finished clip straight to the Composer",
        ]}
      />
    </div>
  );
}
