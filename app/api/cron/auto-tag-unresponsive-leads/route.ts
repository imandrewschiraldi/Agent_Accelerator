import { NextRequest, NextResponse } from "next/server";
import { autoTagUnresponsiveLeads } from "@/lib/autoTagUnresponsiveLeads";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await autoTagUnresponsiveLeads();
  return NextResponse.json(result);
}
