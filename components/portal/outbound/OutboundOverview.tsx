"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type OverviewData = {
  totalContacts: number;
  activeCampaigns: number;
  repliesLast24h: number;
  sentLast24h: number;
  appointmentsUpcoming: number;
  needsHumanCount: number;
  campaigns: { id: string; name: string; sourceType: string; _count: { enrollments: number } }[];
};

function StatCard({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <div className="stat-value">{value}</div>
    </div>
  );
  return href ? (
    <Link href={href} style={{ color: "inherit", textDecoration: "none" }}>
      {body}
    </Link>
  ) : (
    body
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

  if (!data) return <p style={{ color: "var(--sm-text-dim)", fontSize: 14 }}>Loading…</p>;

  return (
    <div>
      <div className="grid-3" style={{ marginBottom: 18 }}>
        <StatCard label="Total Contacts" value={data.totalContacts} />
        <StatCard label="Active Campaigns" value={data.activeCampaigns} />
        <StatCard label="Replies (24h)" value={data.repliesLast24h} />
        <StatCard label="Sent (24h)" value={data.sentLast24h} />
        <StatCard label="Appointments" value={data.appointmentsUpcoming} />
        <StatCard label="Needs You" value={data.needsHumanCount} href="/outbound/inbox?filter=needs_human" />
      </div>

      <div className="card">
        <div className="card-head">
          <h2 className="h2">Running Campaigns</h2>
          {isAdmin && (
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {syncMessage && <span style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>{syncMessage}</span>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={syncNow} disabled={syncing}>
                {syncing ? "Syncing…" : "Sync Sheet Now"}
              </button>
            </div>
          )}
        </div>
        {data.campaigns.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No campaigns running yet.</p>
        ) : (
          <div>
            {data.campaigns.map((c) => (
              <div key={c.id} className="list-row">
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{c.name}</span>
                <span style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                  {c.sourceType === "LIVE_SHEET" ? "Live Sheet" : "List"} · {c._count.enrollments} enrolled
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
