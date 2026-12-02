import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { computeNextBestActions } from "@/lib/nextBestAction";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const items = await computeNextBestActions(guard.session.user.id);
  return NextResponse.json({ items });
}
