import { PageHeading } from "@/components/portal/PageHeading";
import { SocialsAnalyticsDashboard } from "@/components/portal/socials/SocialsAnalyticsDashboard";

export const dynamic = "force-dynamic";

export default function SocialsThreadsPage() {
  return (
    <div>
      <PageHeading slug="socials-platforms-threads" alt="Threads" />
      <SocialsAnalyticsDashboard platform="threads" />
    </div>
  );
}
