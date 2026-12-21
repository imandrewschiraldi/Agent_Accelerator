import { Suspense } from "react";
import { OutboundInbox } from "@/components/portal/outbound/OutboundInbox";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";

export const dynamic = "force-dynamic";

// No heading here at all — matches the reference mockup (Inbox.dc.html),
// which drops straight into the two-pane inbox with no topbar/eyebrow/h1
// above it, unlike every other outbound/socials page.
export default function OutboundInboxPage() {
  return (
    <div className="h-full">
      <OutboundGate>
        {/* useSearchParams() (the ?filter=needs_human deep link from Overview's
            "Needs You" tile) requires a Suspense boundary — see chat/page.tsx's
            own comment on the same requirement. */}
        <Suspense>
          <OutboundInbox />
        </Suspense>
      </OutboundGate>
    </div>
  );
}
