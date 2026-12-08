import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { queueUntexted } from "@/lib/campaigns";

export const maxDuration = 300;

/** Queues all consented, un-texted contacts now instead of waiting for the blast. */
export async function POST() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await queueUntexted(s.agent, s.org);
  return NextResponse.json(result);
}
