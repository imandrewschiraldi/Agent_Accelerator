import { NextRequest, NextResponse } from "next/server";
import { runTimeInStageAutomations } from "@/lib/automationEngine";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await runTimeInStageAutomations();
  return NextResponse.json({ ok: true });
}
