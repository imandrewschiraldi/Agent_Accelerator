"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

type OverviewData = {
  totalContacts: number;
  activeCampaigns: number;
  repliesLast24h: number;
  sentLast24h: number;
  appointmentsUpcoming: number;
  needsHumanCount: number;
  campaigns: { id: string; name: string; sourceType: string; _count: { enrollments: number } }[];
};

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="font-condensed text-[11px] font-bold tracking-[0.08em] text-muted uppercase">{label}</p>
      <p className="mt-1 text-3xl font-extrabold text-white">{value}</p>
    </Card>
  );
}

export function OutboundOverview({ isAdmin }: { isAdmin: boolean }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  function load() {
    fetch("/api/agent/outbound/overview")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setData(json));
  }

  useEffect(() => {
    load();
  }, []);

  async function syncNow() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/agent/outbound/sheet-sync", { method: "POST" });
      const json = await res.json();
      if (json.syncRun?.error) {
        setSyncMessage(json.syncRun.error);
      } else {
        setSyncMessage(`Synced — ${json.syncRun?.rowsNew ?? 0} new contact(s).`);
      }
      load();
    } finally {
      setSyncing(false);
    }
  }

  if (!data) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Total Contacts" value={data.totalContacts} />
        <Tile label="Active Campaigns" value={data.activeCampaigns} />
        <Tile label="Replies (24h)" value={data.repliesLast24h} />
        <Tile label="Sent (24h)" value={data.sentLast24h} />
        <Tile label="Appointments" value={data.appointmentsUpcoming} />
        <Link href="/outbound/inbox?filter=needs_human">
          <Card className="transition-colors hover:border-copper-dim-gradient">
            <p className="font-condensed text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Needs You</p>
            <p className="mt-1 text-3xl font-extrabold text-white">{data.needsHumanCount}</p>
          </Card>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Running Campaigns</CardTitle>
          {isAdmin && (
            <div className="flex items-center gap-3">
              {syncMessage && <span className="text-xs text-muted">{syncMessage}</span>}
              <Button variant="secondary" onClick={syncNow} disabled={syncing}>
                {syncing ? "Syncing…" : "Sync Sheet Now"}
              </Button>
            </div>
          )}
        </CardHeader>
        {data.campaigns.length === 0 ? (
          <p className="text-sm text-muted">No campaigns running yet.</p>
        ) : (
          <ul className="space-y-2">
            {data.campaigns.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-lg bg-surface2 px-4 py-3">
                <span className="text-sm font-semibold text-white">{c.name}</span>
                <span className="text-xs text-muted">
                  {c.sourceType === "LIVE_SHEET" ? "Live Sheet" : "List"} · {c._count.enrollments} enrolled
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
