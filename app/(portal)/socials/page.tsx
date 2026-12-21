import { auth } from "@/lib/auth";
import { SocialsDashboard } from "@/components/portal/socials/SocialsDashboard";

export const dynamic = "force-dynamic";

// The Social Suite's own home/dashboard — matches the reference mockup's
// Main.dc.html, which this suite never had an equivalent real page for
// before (the "Home" segment of the suite toggle used to just land on
// All Platforms instead — see Sidebar.tsx's SUITE_ROUTES).
export default async function SocialsDashboardPage() {
  const session = await auth();
  const firstName = session?.user.name?.split(" ")[0] || "there";

  return (
    <div>
      <SocialsDashboard firstName={firstName} />
    </div>
  );
}
