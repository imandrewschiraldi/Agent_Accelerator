import { SocialsDashboard } from "@/components/portal/socials/SocialsDashboard";

export const dynamic = "force-dynamic";

// The Social Suite's own home/dashboard — matches the reference mockup's
// Main.dc.html, which this suite never had an equivalent real page for
// before (the "Home" segment of the suite toggle used to just land on
// All Platforms instead — see Sidebar.tsx's SUITE_ROUTES). No personal
// greeting here (the real Home page already has its own "Welcome back,
// {name}" on Overview) — same plain SuiteHeading title every other page
// in these two suites uses, so switching suites doesn't read as landing
// in a different app.
export default function SocialsDashboardPage() {
  return (
    <div>
      <SocialsDashboard />
    </div>
  );
}
