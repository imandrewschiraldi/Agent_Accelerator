import { CalendarClock } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsComposerPage() {
  return (
    <div>
      <PageHeading slug="socials-composer" alt="Composer" />
      <SocialsComingSoon
        icon={CalendarClock}
        title="Write once, post everywhere"
        description="Draft a post, pick which connected platforms it goes to, and schedule it for later — or publish right away."
        bullets={[
          "One draft, multiple platforms at once",
          "Photo, video, and text posts",
          "Schedule for a specific date and time",
          "A calendar view of everything queued up",
        ]}
      />
    </div>
  );
}
