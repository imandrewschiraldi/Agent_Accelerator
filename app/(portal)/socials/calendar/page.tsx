import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsCalendar } from "@/components/portal/socials/SocialsCalendar";

export const dynamic = "force-dynamic";

export default function SocialsCalendarPage() {
  return (
    <div>
      <PageHeading slug="socials-calendar" alt="Content Calendar" />
      <SocialsCalendar />
    </div>
  );
}
