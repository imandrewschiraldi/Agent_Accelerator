import { redirect } from "next/navigation";
import { Orbitron } from "next/font/google";
import { auth } from "@/lib/auth";
import { getAgencySettings } from "@/lib/agencySettings";
import { LeaderboardPanel } from "@/components/portal/LeaderboardPanel";
import { LeaderboardVisibilityToggle } from "@/components/portal/LeaderboardVisibilityToggle";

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

  // No page heading and no `main` gutter here — the Arena stage is meant
  // to reach the edges of the content area, not sit in a padded/titled
  // page like everything else (see lib/fullBleedRoutes.ts). These negative
  // margins cancel AppShell main's own `px-4 pt-2 pb-8 sm:px-6 lg:px-10`
  // exactly, the same trick EmbeddedTool uses for /scripts and
  // /commission-calculator.
  return (
    <div
      className={`${orbitron.variable} -mx-4 -mt-2 -mb-8 sm:-mx-6 lg:-mx-10`}
    >
      {isAdmin && (
        <div className="px-4 pt-4 sm:px-6 lg:px-10">
          <LeaderboardVisibilityToggle initialEnabled={leaderboardEnabled} />
        </div>
      )}
      <LeaderboardPanel />
    </div>
  );
}
