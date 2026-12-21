import { Users, CalendarClock, Phone } from "lucide-react";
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
      pillLabel="Locked until launch"
      heading="We're glad you're excited for the Outbound Suite"
      description="This will be your home and main hub for SMS lead generation — taking your contact data, reaching leads by text at scale, and using AI to handle replies and book appointments straight onto your calendar. Think of it as marketing and lead gen that runs itself over SMS, around the clock."
      bullets={[
        {
          icon: Users,
          iconBg: "rgba(198,109,53,0.16)",
          iconColor: "var(--sm-copper)",
          title: "Reach leads by text, at scale",
          description: "Bring in your own lists or a live sheet and text every one of them automatically.",
        },
        {
          icon: CalendarClock,
          iconBg: "rgba(241,140,65,0.16)",
          iconColor: "var(--sm-copper-hi)",
          title: "AI replies and books the appointment",
          description: "The AI agent answers, qualifies, and puts the appointment on your calendar — no manual follow-up.",
        },
        {
          icon: Phone,
          iconBg: "rgba(52,211,153,0.16)",
          iconColor: "var(--sm-green)",
          title: "Connect your own telephony",
          description:
            "Bring your own number through a provider like Signal House, Twilio, or SendBlue — same model as the Social Suite's AI connections.",
        },
      ]}
      closing="We're excited to have you join the Outbound Suite. When it launches, you'll be notified right here to connect a telephony provider — Signal House, Twilio, or SendBlue — and you'll be up and texting within minutes."
    />
  );
}
