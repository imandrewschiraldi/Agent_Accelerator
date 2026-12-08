import { NextResponse, after } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { syncAgent } from "@/lib/sync";

export const maxDuration = 300;

// Google Drive push notification: the agent's sheet changed.
export async function POST(request: Request) {
  const channelId = request.headers.get("x-goog-channel-id");
  const token = request.headers.get("x-goog-channel-token");
  const state = request.headers.get("x-goog-resource-state");
  if (!channelId || !token) return NextResponse.json({ ok: true });

  const db = adminDb();
  const { data: agent } = await db
    .from("agents")
    .select("id, drive_channel_token")
    .eq("drive_channel_id", channelId)
    .maybeSingle();
  if (!agent || agent.drive_channel_token !== token) return NextResponse.json({ ok: true });
  if (state === "sync") return NextResponse.json({ ok: true }); // channel handshake

  // Google can fire several pings per edit burst; import at most once a minute.
  const { data: recent } = await db
    .from("sync_runs")
    .select("id")
    .eq("agent_id", agent.id)
    .gte("started_at", new Date(Date.now() - 60_000).toISOString())
    .limit(1);
  if (!recent?.length) after(() => syncAgent(agent.id as string, "push").then(() => undefined));
  return NextResponse.json({ ok: true });
}
