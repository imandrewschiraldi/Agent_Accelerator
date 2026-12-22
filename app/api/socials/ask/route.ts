import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { runSchedulingAssistant } from "@/lib/socials/bulkSchedule";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = (await request.json().catch(() => null)) as { message?: string } | null;
  const message = body?.message?.trim();
  if (!message) {
    return NextResponse.json({ error: "Ask for something first." }, { status: 400 });
  }
  if (message.length > 500) {
    return NextResponse.json({ error: "Keep that under 500 characters." }, { status: 400 });
  }

  try {
    const result = await runSchedulingAssistant(guard.session.user.id, message);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Dashboard ask-AI scheduling failed", err);
    return NextResponse.json({ error: "Something went wrong running that — try again." }, { status: 500 });
  }
}
