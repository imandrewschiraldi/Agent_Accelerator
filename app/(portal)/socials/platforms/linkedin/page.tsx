import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsLinkedInPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-linkedin" alt="LinkedIn" />
      <SocialsAnalyticsDashboard platform="linkedin" />
    </div>
  );
}
