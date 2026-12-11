import { NextRequest, NextResponse } from "next/server";
import { runOutboundSheetSyncCron } from "@/lib/outbound/sheetSyncCron";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runOutboundSheetSyncCron();
  return NextResponse.json(result);
}
