import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsFacebookPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-facebook" alt="Facebook" />
      <SocialsAnalyticsDashboard platform="facebook" />
    </div>
  );
}
