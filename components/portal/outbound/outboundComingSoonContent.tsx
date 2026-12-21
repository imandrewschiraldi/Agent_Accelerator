import { Users, CalendarClock, Phone } from "lucide-react";

/** The Outbound Suite's "coming soon" copy — literally the reference
 * mockup's Overview.dc.html, shared between the Overview page itself
 * (unconditional, since there's no real telephony connected yet) and
 * OutboundGate's locked-tab fallback (Inbox/Leads/Campaigns/AI Agent/
 * Manage), so the two can never drift apart. */
export const OUTBOUND_COMING_SOON = {
  pillLabel: "Locked until launch",
  heading: "We're glad you're excited for the Outbound Suite",
  description:
    "This will be your home and main hub for SMS lead generation — taking your contact data, reaching leads by text at scale, and using AI to handle replies and book appointments straight onto your calendar. Think of it as marketing and lead gen that runs itself over SMS, around the clock.",
  bullets: [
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
  ],
  closing:
    "We're excited to have you join the Outbound Suite. When it launches, you'll be notified right here to connect a telephony provider — Signal House, Twilio, or SendBlue — and you'll be up and texting within minutes.",
};
