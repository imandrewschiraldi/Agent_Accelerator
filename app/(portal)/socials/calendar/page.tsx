import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsCalendar } from "@/components/portal/socials/SocialsCalendar";

export const dynamic = "force-dynamic";

export default function SocialsCalendarPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Create" title="Content Calendar" />
      <SocialsCalendar />
    </div>
  );
}
