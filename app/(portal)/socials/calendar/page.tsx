import { CalendarDays } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsCalendarPage() {
  return (
    <div>
      <PageHeading slug="socials-calendar" alt="Content Calendar" />
      <SocialsComingSoon
        icon={CalendarDays}
        title="Everything scheduled, in one calendar"
        description="A month/week view of every post queued across every connected platform, drag-and-drop to reschedule."
        bullets={[
          "Every platform's scheduled posts in one place",
          "Drag to reschedule",
          "Jump straight into the Composer from any day",
        ]}
      />
    </div>
  );
}
