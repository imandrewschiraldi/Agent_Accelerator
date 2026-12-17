import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsTikTokPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-tiktok" alt="TikTok" />
      <SocialsAnalyticsDashboard platform="tiktok" />
    </div>
  );
}
