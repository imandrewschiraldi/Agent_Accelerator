import { OutboundOverview } from "@/components/portal/outbound/OutboundOverview";
import { PageHeading } from "@/components/portal/PageHeading";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Overview is the one outbound/* page that isn't admin-gated — every role
// can see the suite's own stats and running campaigns; the actual
// operator tools (Inbox, Leads, Campaigns, AI Agents, Manage) stay behind
// OutboundGate, same as before. See Sidebar.tsx's SuiteToggle/NavLinks for
// the matching sidebar treatment (toggle unlocked, those 5 tabs locked).
export default async function OutboundOverviewPage() {
  const session = await auth();
  return (
    <div>
      <PageHeading slug="outbound-overview" alt="Outbound Suite" />
      <OutboundOverview isAdmin={session?.user.role === "ADMIN"} />
    </div>
  );
}
