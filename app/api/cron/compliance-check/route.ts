import { NextRequest, NextResponse } from "next/server";
import {
  runOnboardingWritingNumberNudges,
  runComplianceExpirationWarnings,
  runF90StalledOnboardingNudge,
} from "@/lib/complianceCheck";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [nudges, expirations, f90Stalled] = await Promise.all([
    runOnboardingWritingNumberNudges(),
    runComplianceExpirationWarnings(),
    runF90StalledOnboardingNudge(),
  ]);
  return NextResponse.json({ nudges, expirations, f90Stalled });
}
