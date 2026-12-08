"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { Button } from "@/components/ui";

interface Run {
  status: "running" | "complete" | "failed";
  trigger: string;
  started_at: string;
  finished_at: string | null;
  rows_new: number;
  rows_updated: number;
  rows_skipped: number;
  texts_queued: number;
  sheet_modified_at: string | null;
  error: string | null;
}

const TRIGGERS: Record<string, string> = {
  blast: "Morning blast",
  poll: "Morning import",
  manual: "Sync",
  upload: "File import",
  push: "Live update",
  edit: "Edit sync",
};

function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

export function SyncBanner({ hasSheet }: { hasSheet: boolean }) {
  const [run, setRun] = useState<Run | null>(null);
  const [syncTime, setSyncTime] = useState("10:30");
  const [timezone, setTimezone] = useState("America/New_York");
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/scan-status", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setRun(json.run);
    setSyncTime(json.syncTime);
    setTimezone(json.timezone);
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, run?.status === "running" || requesting ? 4000 : 30000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load, run?.status, requesting]);

  async function syncNow() {
    setRequesting(true);
    await fetch("/api/sync", { method: "POST" });
    setTimeout(async () => {
      await load();
      setRequesting(false);
    }, 2500);
  }

  const running = requesting || run?.status === "running";
  const tzShort = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value;
  const [h, m] = syncTime.split(":").map(Number);
  const blastLabel = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"} ${tzShort ?? ""}`;

  return (
    <div
      className={clsx(
        "flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-6 py-2 text-sm",
        running ? "border-mint/40 bg-mint-50 text-brand-800" : run?.status === "failed" ? "border-red-200 bg-red-50 text-red-800" : "border-line bg-white text-muted",
      )}
      role="status"
    >
      {running ? (
        <span className="flex items-center gap-2 font-medium">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-mint" />
          Sync in progress: reading your sheet…
        </span>
      ) : run?.status === "failed" ? (
        <span>
          <strong>{TRIGGERS[run.trigger] ?? "Sync"} failed:</strong> {run.error}
        </span>
      ) : run ? (
        <span>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-mint" />
          <strong className="text-brand">{TRIGGERS[run.trigger] ?? "Sync"} complete</strong> {ago(run.finished_at ?? run.started_at)}:{" "}
          {run.rows_new} new, {run.rows_updated} updated
          {run.trigger === "blast" ? `, ${run.texts_queued} texts queued` : ""}
          {run.error ? <span className="ml-1 text-amber-700">({run.error})</span> : null}
        </span>
      ) : (
        <span>{hasSheet ? "No sync yet." : "Connect your Google Sheet on Integrations to start."}</span>
      )}
      {run?.sheet_modified_at ? <span>Sheet last edited {ago(run.sheet_modified_at)}</span> : null}
      <span>Next blast {blastLabel}</span>
      <Button size="sm" variant="ghost" className="ml-auto" onClick={syncNow} disabled={running || !hasSheet}>
        {running ? "Syncing…" : "Sync now"}
      </Button>
    </div>
  );
}
