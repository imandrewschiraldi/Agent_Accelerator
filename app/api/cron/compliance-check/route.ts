import { NextRequest, NextResponse } from "next/server";
import { runOnboardingWritingNumberNudges, runComplianceExpirationWarnings } from "@/lib/complianceCheck";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [nudges, expirations] = await Promise.all([
    runOnboardingWritingNumberNudges(),
    runComplianceExpirationWarnings(),
  ]);
  return NextResponse.json({ nudges, expirations });
}
