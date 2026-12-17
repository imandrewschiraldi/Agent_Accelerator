import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsInstagramPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-instagram" alt="Instagram" />
      <SocialsAnalyticsDashboard platform="instagram" />
    </div>
  );
}
