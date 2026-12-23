import { Montserrat } from "next/font/google";
import { PersonalDashboardClient } from "@/components/portal/dashboard/PersonalDashboardClient";

export const dynamic = "force-dynamic";

// Geometric sans for the Commissions Paid card's big number below — only
// this page uses it, so it's loaded here rather than globally in
// app/layout.tsx.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
});

export default function PortalDashboardPage() {
  return (
    <div className={montserrat.variable}>
      <PersonalDashboardClient />
    </div>
  );
}
