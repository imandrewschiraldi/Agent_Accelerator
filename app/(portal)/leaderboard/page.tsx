import { redirect } from "next/navigation";
import { Bungee } from "next/font/google";
import { auth } from "@/lib/auth";
import { getAgencySettings } from "@/lib/agencySettings";
import { LeaderboardPanel } from "@/components/portal/LeaderboardPanel";
import { LeaderboardVisibilityToggle } from "@/components/portal/LeaderboardVisibilityToggle";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

// Big neon marquee face for the "LIVE LEADERBOARD" title below — matches
// the reference template's own font choice, only used on this page, so
// it's loaded here rather than globally in app/layout.tsx.
const bungee = Bungee({
  variable: "--font-bungee",
  subsets: ["latin"],
  weight: ["400"],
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
    <div className={bungee.variable}>
      <PageHeading slug="leaderboard" alt="Leaderboard" />
      {isAdmin && (
        <LeaderboardVisibilityToggle initialEnabled={leaderboardEnabled} />
      )}
      <LeaderboardPanel />
    </div>
  );
}
