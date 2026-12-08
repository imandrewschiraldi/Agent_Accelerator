import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { writeReply, type ChatLine } from "@/lib/ai";

export const maxDuration = 60;

/** AI Agent Studio test chat: runs the unsaved prompt against a pretend lead. Sends nothing. */
export async function POST(request: Request) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    ai_system_prompt?: string;
    ai_qualifying_rules?: string;
    booking_link?: string;
    lead?: { business_name?: string; owner_name?: string; monthly_revenue?: number | null; state?: string };
    history?: ChatLine[];
  };
  const history = (body.history ?? []).filter((l) => l && (l.from === "us" || l.from === "them") && typeof l.text === "string").slice(-20);
  if (!history.length || history[history.length - 1].from !== "them") {
    return NextResponse.json({ error: "Type a prospect message first." }, { status: 400 });
  }
  try {
    const draft = await writeReply({
      agent: {
        full_name: s.agent.full_name,
        ai_system_prompt: String(body.ai_system_prompt ?? s.agent.ai_system_prompt).slice(0, 8000),
        ai_qualifying_rules: String(body.ai_qualifying_rules ?? s.agent.ai_qualifying_rules).slice(0, 4000),
        booking_link: body.booking_link ?? s.agent.booking_link,
      },
      orgName: s.org.name,
      contact: {
        business_name: body.lead?.business_name ?? "Sunrise Auto Repair",
        owner_name: body.lead?.owner_name ?? "Maria Lopez",
        monthly_revenue: body.lead?.monthly_revenue ?? null,
        time_in_business: null,
        state: body.lead?.state ?? "FL",
        notes: null,
        extra: {},
      },
      history,
      billing: { agentId: s.agent.id, orgId: s.org.id },
    });
    return NextResponse.json(draft);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
