"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import {
  Sparkles,
  StickyNote,
  PhoneCall,
  ArrowRightLeft,
  FileCheck,
  CalendarClock,
} from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leadStatus";
import { POLICY_STATUS_LABELS } from "@/lib/policy";
import type { ActivityEntry } from "@/lib/activity";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { History } from "lucide-react";

function leadStatusLabel(status: string) {
  return LEAD_STATUS_LABELS[status as LeadStatus] ?? status;
}

// Loosely typed on purpose — POLICY_STATUS_LABELS only covers the legacy
// two-value PolicyStatus (lib/policy.ts), while the real Prisma enum (and
// so PolicyStatusHistory rows) also has CHARGEBACK; falling back to the raw
// value keeps this timeline rendering correctly either way rather than
// erroring on a status the label map doesn't know yet.
function policyStatusLabel(status: string) {
  return (POLICY_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

const ICONS: Record<ActivityEntry["type"], typeof Sparkles> = {
  CREATED: Sparkles,
  NOTE: StickyNote,
  CONTACT: PhoneCall,
  STAGE: ArrowRightLeft,
  POLICY_STATUS: FileCheck,
  POLICY_SUBMITTED: FileCheck,
  EVENT: CalendarClock,
};

function entryText(entry: ActivityEntry): { title: string; subtitle?: string } {
  switch (entry.type) {
    case "CREATED":
      return { title: entry.label };
    case "NOTE":
      return {
        title: `Note added${entry.author ? ` by ${entry.author}` : ""}`,
        subtitle: entry.body,
      };
    case "CONTACT":
      return {
        title: `Marked ${leadStatusLabel(entry.status)}`,
        subtitle: entry.actor ? `by ${entry.actor}` : undefined,
      };
    case "STAGE":
      return {
        title: entry.fromStage
          ? `Moved from ${entry.fromStage} to ${entry.toStage}`
          : `Moved to ${entry.toStage}`,
        subtitle: [
          entry.actor ? `by ${entry.actor}` : null,
          entry.lostReason ? `— "${entry.lostReason}"` : null,
        ]
          .filter(Boolean)
          .join(" ") || undefined,
      };
    case "POLICY_STATUS":
      return {
        title: entry.fromStatus
          ? `Status changed from ${policyStatusLabel(entry.fromStatus)} to ${policyStatusLabel(entry.toStatus)}`
          : `Status set to ${policyStatusLabel(entry.toStatus)}`,
        subtitle: entry.actor ? `by ${entry.actor}` : undefined,
      };
    case "POLICY_SUBMITTED":
      return {
        title: `Policy submitted — ${entry.carrier}`,
        subtitle: `$${entry.annualPremium.toLocaleString()}/yr`,
      };
    case "EVENT":
      return { title: `Appointment: ${entry.title}` };
  }
}

/** The unified activity feed for one Lead or Policy record — every signal
 *  this app already tracks separately (notes, contact-log touches, stage
 *  moves, policy status changes, the policy itself being submitted, linked
 *  appointments) collapsed into one chronological story, the way
 *  GoHighLevel's own Opportunity activity feed works. Pass exactly one of
 *  leadId/policyId — see app/api/portal/activity/route.ts for how a
 *  Policy's feed also folds in its originating Lead's own history. */
export function ActivityTimeline({
  leadId,
  policyId,
  // Bump this (e.g. after adding a note or changing stage on an
  // already-mounted detail page) to force a refetch — leadId/policyId alone
  // don't change on those actions, so without this the feed would only
  // ever reflect what existed when the page first loaded.
  refreshKey,
}: {
  leadId?: string;
  policyId?: string;
  refreshKey?: number | string;
}) {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function load() {
      setEntries(null);
      setError(null);
      const params = leadId ? `leadId=${leadId}` : `policyId=${policyId}`;
      fetch(`/api/portal/activity?${params}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((data) => setEntries(data.entries))
        .catch(() => setError("Failed to load activity."));
    }
    load();
  }, [leadId, policyId, refreshKey]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity</CardTitle>
      </CardHeader>
      {error ? (
        <p className="text-sm text-red-light">{error}</p>
      ) : !entries ? (
        <Skeleton rows={3} />
      ) : entries.length === 0 ? (
        <EmptyState icon={History} message="No activity yet." />
      ) : (
        <ol className="space-y-3">
          {entries.map((entry, i) => {
            const Icon = ICONS[entry.type];
            const { title, subtitle } = entryText(entry);
            return (
              <li key={i} className="flex gap-3">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface2 text-muted">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1 border-b border-border pb-3 last:border-b-0 last:pb-0">
                  <p className="text-sm text-white">{title}</p>
                  {subtitle && (
                    <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
                  )}
                  <p className="font-condensed mt-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                    {format(new Date(entry.at), "MMM d, yyyy h:mm a")}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
