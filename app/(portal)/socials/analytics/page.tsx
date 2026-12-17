import { BarChart3 } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsAnalyticsPage() {
  return (
    <div>
      <PageHeading slug="socials-analytics" alt="Analytics" />
      <SocialsComingSoon
        icon={BarChart3}
        title="How every post and page is actually doing"
        description="Views, likes, comments, shares, and follower growth for every connected platform, pulled into one view."
        bullets={[
          "Per-post performance across every platform",
          "Follower and growth trends over time",
          "Best-performing content, surfaced automatically",
        ]}
      />
    </div>
  );
}
