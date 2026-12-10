import { redirect } from "next/navigation";
import { Orbitron } from "next/font/google";
import { auth } from "@/lib/auth";
import { getAgencySettings } from "@/lib/agencySettings";
import { LeaderboardPanel } from "@/components/portal/LeaderboardPanel";
import { LeaderboardVisibilityToggle } from "@/components/portal/LeaderboardVisibilityToggle";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

// Tech/scoreboard face for "THE ARENA" title and stat numbers below —
// only this page uses it, so it's loaded here rather than globally in
// app/layout.tsx (same convention as the dashboard page's Commissions
// Paid card).
const orbitron = Orbitron({
  variable: "--font-scoreboard",
  subsets: ["latin"],
  weight: ["600", "700", "900"],
});

export default async function PortalLeaderboardPage() {
  const session = await auth();
  const isAdmin = session?.user.role === "ADMIN";
  const { leaderboardEnabled } = await getAgencySettings();

  // The master switch hides this page from everyone but admins — an admin
  // always keeps access (and the toggle below) so it can be turned back on.
  if (!leaderboardEnabled && !isAdmin) {
    redirect("/overview");
  }

  return (
    <div className={orbitron.variable}>
      <PageHeading slug="leaderboard" alt="Leaderboard" />
      {isAdmin && (
        <LeaderboardVisibilityToggle initialEnabled={leaderboardEnabled} />
      )}
      <LeaderboardPanel />
    </div>
  );
}
