import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { syncAgent } from "@/lib/sync";
import { processQueue } from "@/lib/queue";
import { renewDriveWatch } from "@/lib/drive-watch";
import { localDateKey, localParts, parseHHMM, zonedTime } from "@/lib/time";
import type { Organization } from "@/lib/types";

const POLL_WINDOW_MIN = 60; // poll sheets in the hour before the blast
const POLL_EVERY_MIN = 15;

/**
 * Runs every minute (Vercel Cron). For each org, in its own time zone:
 *  - in the hour before sync_time: import every agent's sheet every 15 min
 *  - at sync_time: import + queue all un-texted contacts (once per day)
 * Then sends whatever is due in the queue, and renews Drive watch channels.
 */
export async function cronTick() {
  const db = adminDb();
  const now = new Date();
  const { data: orgs } = await db.from("organizations").select("*").returns<Organization[]>();
  const report = { polled: 0, blasted: 0, sent: 0, renewed: 0 };

  for (const org of orgs ?? []) {
    const p = localParts(now, org.timezone);
    if (org.sync_weekdays_only && (p.weekday === 0 || p.weekday === 6)) continue;
    const { hour, minute } = parseHHMM(org.sync_time);
    const blastAt = zonedTime(p.year, p.month, p.day, hour, minute, org.timezone);
    const minsToBlast = (blastAt.getTime() - now.getTime()) / 60_000;

    const { data: agents } = await db
      .from("agents")
      .select("id, google_sheet_id")
      .eq("org_id", org.id)
      .eq("active", true)
      .not("google_sheet_id", "is", null);

    for (const a of agents ?? []) {
      if (minsToBlast <= 0 && minsToBlast > -180) {
        // Blast once per local day.
        const { data: done } = await db
          .from("sync_runs")
          .select("id, started_at")
          .eq("agent_id", a.id)
          .eq("trigger", "blast")
          .gte("started_at", new Date(now.getTime() - 24 * 3600_000).toISOString());
        const today = localDateKey(now, org.timezone);
        if (!(done ?? []).some((r) => localDateKey(new Date(r.started_at as string), org.timezone) === today)) {
          await syncAgent(a.id as string, "blast");
          report.blasted++;
        }
      } else if (minsToBlast > 0 && minsToBlast <= POLL_WINDOW_MIN && Math.round(minsToBlast) % POLL_EVERY_MIN === 0) {
        await syncAgent(a.id as string, "poll");
        report.polled++;
      }
    }
  }

  // Renew Drive change channels that expire within 2 hours.
  const { data: expiring } = await db
    .from("agents")
    .select("id, org_id, google_sheet_id, drive_channel_id, drive_resource_id")
    .not("google_sheet_id", "is", null)
    .or(`drive_channel_expires_at.is.null,drive_channel_expires_at.lt.${new Date(now.getTime() + 2 * 3600_000).toISOString()}`)
    .limit(5);
  for (const a of expiring ?? []) {
    await renewDriveWatch(a as { id: string; org_id: string; google_sheet_id: string | null; drive_channel_id: string | null; drive_resource_id: string | null });
    report.renewed++;
  }

  const { sent } = await processQueue();
  report.sent = sent;
  return report;
}
