import { Suspense } from "react";
import { OutboundInbox } from "@/components/portal/outbound/OutboundInbox";
import { OutboundGate } from "@/components/portal/outbound/OutboundGate";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default function OutboundInboxPage() {
  return (
    <div>
      <PageHeading slug="outbound-inbox" alt="Inbox" />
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
