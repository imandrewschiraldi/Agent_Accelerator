import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { fullPlatform } from "@/lib/plan";

export const dynamic = "force-dynamic";

/** Tasks that just came due, for browser notifications. Each is returned once. */
export async function GET() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await fullPlatform(s.agent.org_id))) return NextResponse.json({ error: "The Home CRM isn't on your plan yet." }, { status: 403 });
  const { data: due } = await s.supabase
    .from("tasks")
    .select("id, title, due_at, contact_id")
    .eq("agent_id", s.agent.id)
    .is("done_at", null)
    .is("notified_at", null)
    .lte("due_at", new Date(Date.now() + 60_000).toISOString())
    .limit(10);
  if (due?.length) {
    await s.supabase.from("tasks").update({ notified_at: new Date().toISOString() }).in("id", due.map((t) => t.id));
  }
  return NextResponse.json({ due: due ?? [] });
}
