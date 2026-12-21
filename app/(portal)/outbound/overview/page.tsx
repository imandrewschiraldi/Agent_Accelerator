import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";
import { OUTBOUND_COMING_SOON } from "@/components/portal/outbound/outboundComingSoonContent";

export const dynamic = "force-dynamic";

// Matches the reference mockup's own Overview.dc.html exactly — the
// Outbound Suite doesn't have a real telephony provider connected yet
// (no Signal House/Twilio/SendBlue hookup), so there's no real sending
// happening regardless of role, and a stat dashboard full of zeros reads
// as broken rather than honest. The same "coming soon" copy OutboundGate
// shows on the 5 locked operator tabs, just unconditional here since
// Overview itself was never gated (see Sidebar.tsx's SuiteToggle/
// NavLinks for the matching sidebar treatment).
export default function OutboundOverviewPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Outbound Suite" title="Coming soon" />
      <SocialsComingSoon {...OUTBOUND_COMING_SOON} />
    </div>
  );
}
