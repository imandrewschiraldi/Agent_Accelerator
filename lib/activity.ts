// Shared shape for the unified per-record Activity Timeline (see
// app/api/portal/activity/route.ts, which builds these, and
// components/portal/ActivityTimeline.tsx, which renders them) — pure types
// only, so the client component can import it with no server-only code
// coming along for the ride.
export type ActivityEntry =
  | { type: "CREATED"; at: string; label: string }
  | { type: "NOTE"; at: string; body: string; author: string | null }
  | { type: "CONTACT"; at: string; status: string; actor: string | null }
  | {
      type: "STAGE";
      at: string;
      fromStage: string | null;
      toStage: string;
      actor: string | null;
      lostReason: string | null;
    }
  | {
      type: "POLICY_STATUS";
      at: string;
      fromStatus: string | null;
      toStatus: string;
      actor: string | null;
    }
  | {
      type: "POLICY_SUBMITTED";
      at: string;
      clientName: string;
      carrier: string;
      annualPremium: number;
    }
  | { type: "EVENT"; at: string; title: string; allDay: boolean };
