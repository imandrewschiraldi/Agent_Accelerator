import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { syncAgentSheet } from "@/lib/outbound/sheetSync";
import { runLiveSheetEnrollment } from "@/lib/outbound/enrollment";

export async function POST() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const syncRun = await syncAgentSheet(auth.session.user.id, "manual");
  await runLiveSheetEnrollment(auth.session.user.id);
  return NextResponse.json({ syncRun });
}
