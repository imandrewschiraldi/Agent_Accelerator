import { auth } from "@/lib/auth";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { OUTBOUND_COMING_SOON } from "@/components/portal/outbound/outboundComingSoonContent";

/** The outbound suite's operator tools (Inbox, Leads, Campaigns, AI
 * Agents, Manage) are admin-only — Overview is the one exception and
 * never wraps its content in this (see Sidebar.tsx's NavLinks for the
 * matching per-tab lock in the nav, and its own page.tsx for why Overview
 * is unwrapped — it shows this exact same OUTBOUND_COMING_SOON content
 * directly and unconditionally, since there's no real telephony provider
 * connected yet regardless of role). This wraps each of the other 5
 * pages' real content so a non-admin gets the same "coming soon" message
 * no matter which one they land on — including by typing the URL
 * directly, which a sidebar-only lock can't stop. */
export async function OutboundGate({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (session?.user.role === "ADMIN") {
    return <>{children}</>;
  }

  return <SocialsComingSoon {...OUTBOUND_COMING_SOON} />;
}
