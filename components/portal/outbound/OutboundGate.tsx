import { Megaphone } from "lucide-react";
import { auth } from "@/lib/auth";
import { SocialsComingSoon } from "@/components/portal/socials/SocialsComingSoon";

/** Outbound Suite is admin-only (see SuiteToggle's outboundLocked in
 * Sidebar.tsx) — that lock was previously only a sidebar affordance, with
 * no server-side check behind it, so a non-admin who typed the URL
 * directly still got the real, working suite. This wraps every outbound/*
 * page's real content so a non-admin gets the same "coming soon" message
 * no matter which outbound URL they land on, instead of either the live
 * admin tool or a bare redirect. */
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
