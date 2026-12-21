import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsTikTokPage() {
  return (
    <div>
      <SuiteHeading title="TikTok" />
      <SocialsAnalyticsDashboard platform="tiktok" />
    </div>
  );
}
