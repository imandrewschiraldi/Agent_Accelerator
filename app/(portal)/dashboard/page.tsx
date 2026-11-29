import { Orbitron } from "next/font/google";
import { PersonalDashboardClient } from "@/components/portal/dashboard/PersonalDashboardClient";

export const dynamic = "force-dynamic";

// Digital-scoreboard look for the Commissions Paid card's big number below
// — only this page uses it, so it's loaded here rather than globally in
// app/layout.tsx.
const orbitron = Orbitron({
  variable: "--font-scoreboard",
  subsets: ["latin"],
  weight: ["600", "700", "900"],
});

export default function PortalDashboardPage() {
  return (
    <div className={orbitron.variable}>
      <PersonalDashboardClient />
    </div>
  );
}
