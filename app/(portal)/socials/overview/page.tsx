import { Share2 } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsOverviewPage() {
  return (
    <div>
      <PageHeading slug="socials-overview" alt="Socials" />
      <SocialsComingSoon
        icon={Share2}
        title="Your personal-brand command center"
        description="A dashboard of every connected platform, what's scheduled, and how your last posts performed — all in one place."
        bullets={[
          "Connected-account status at a glance",
          "Upcoming scheduled posts across every platform",
          "Recent post performance summary",
        ]}
      />
    </div>
  );
}
