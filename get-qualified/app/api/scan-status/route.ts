import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Latest sync run, for the status banner. */
export async function GET() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data } = await s.supabase
    .from("sync_runs")
    .select("*")
    .eq("agent_id", s.agent.id)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return NextResponse.json({ run: data, syncTime: s.org.sync_time, timezone: s.org.timezone });
}
