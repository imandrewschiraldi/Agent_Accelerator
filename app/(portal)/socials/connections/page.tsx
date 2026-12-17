import { Link2 } from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

export const dynamic = "force-dynamic";

export default function SocialsConnectionsPage() {
  return (
    <div>
      <PageHeading slug="socials-connections" alt="Connections" />
      <SocialsComingSoon
        icon={Link2}
        title="Connect your platforms"
        description="Link Instagram, LinkedIn, X, Threads, Facebook, and TikTok so you can post, schedule, and track everything from here."
        bullets={[
          "Instagram, LinkedIn, X (Twitter), Threads, Facebook, TikTok",
          "Each platform needs its own developer app — more on that soon",
          "Manage and disconnect accounts at any time",
        ]}
      />
    </div>
  );
}
