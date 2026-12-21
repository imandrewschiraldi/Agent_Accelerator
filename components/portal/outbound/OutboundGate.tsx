import { Megaphone } from "lucide-react";
import { auth } from "@/lib/auth";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

/** The outbound suite's operator tools (Inbox, Leads, Campaigns, AI
 * Agents, Manage) are admin-only — Overview is the one exception and
 * never wraps its content in this (see Sidebar.tsx's NavLinks for the
 * matching per-tab lock in the nav, and its own page.tsx for why Overview
 * is unwrapped). This wraps each of the other 5 pages' real content so a
 * non-admin gets the same "coming soon" message no matter which one they
 * land on — including by typing the URL directly, which a sidebar-only
 * lock can't stop. */
export async function OutboundGate({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (session?.user.role === "ADMIN") {
    return <>{children}</>;
  }

  return (
    <SocialsComingSoon
      icon={Megaphone}
      title="Outbound Suite"
      description="Your home for SMS lead generation — reaching leads by text at scale, with AI handling replies and booking appointments straight onto your calendar."
      bullets={[
        "Reach leads by text, at scale — bring your own lists or a live sheet",
        "AI replies and books the appointment, qualifying and scheduling automatically",
        "Connect your own telephony when it launches — Signal House, Twilio, or SendBlue",
      ]}
    />
  );
}
