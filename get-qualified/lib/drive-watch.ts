import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { adminDb } from "@/lib/supabase/admin";
import { stopWatch, watchSheet } from "@/lib/sheets/google";

/** (Re)registers the Drive change channel for an agent's sheet. Best effort. */
export async function renewDriveWatch(agent: {
  id: string;
  org_id: string;
  google_sheet_id: string | null;
  drive_channel_id?: string | null;
  drive_resource_id?: string | null;
}) {
  if (!process.env.APP_URL?.startsWith("https://")) return; // Google only calls HTTPS endpoints.
  if (agent.drive_channel_id && agent.drive_resource_id) await stopWatch(agent.org_id, agent.drive_channel_id, agent.drive_resource_id);
  if (!agent.google_sheet_id) return;
  const channelId = randomUUID();
  const token = randomBytes(24).toString("hex");
  try {
    const ch = await watchSheet(agent.org_id, agent.google_sheet_id, channelId, token);
    await adminDb()
      .from("agents")
      .update({
        drive_channel_id: ch.id,
        drive_resource_id: ch.resourceId,
        drive_channel_token: token,
        drive_channel_expires_at: ch.expiration ? new Date(Number(ch.expiration)).toISOString() : null,
      })
      .eq("id", agent.id);
  } catch (err) {
    console.warn("Drive watch failed (polling still covers this sheet):", (err as Error).message);
  }
}
