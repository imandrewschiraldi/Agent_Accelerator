import { Suspense } from "react";
import { OutboundInbox } from "@/components/portal/outbound/OutboundInbox";

export const dynamic = "force-dynamic";

export default function OutboundInboxPage() {
  return (
    <div>
      <h1 className="font-condensed mb-6 text-2xl font-extrabold tracking-wide text-white uppercase">Inbox</h1>
      {/* useSearchParams() (the ?filter=needs_human deep link from Overview's
          "Needs You" tile) requires a Suspense boundary — see chat/page.tsx's
          own comment on the same requirement. */}
      <Suspense>
        <OutboundInbox />
      </Suspense>
    </div>
  );
}
