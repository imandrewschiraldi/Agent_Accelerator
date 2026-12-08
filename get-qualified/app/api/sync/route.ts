import { NextResponse, after } from "next/server";
import { agentOrNull } from "@/lib/session";
import { syncAgent } from "@/lib/sync";

export const maxDuration = 300;

/** Sync Now: import new rows from the agent's sheet (doesn't send texts). */
export async function POST() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  after(() => syncAgent(s.agent.id, "manual").then(() => undefined));
  return NextResponse.json({ ok: true });
}
