import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { createListFromExistingLeads } from "@/lib/outbound/listIngest";

export async function POST(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const name = body?.name as string | undefined;
  const leadIds = body?.leadIds as string[] | undefined;
  if (!name?.trim() || !Array.isArray(leadIds) || leadIds.length === 0) {
    return NextResponse.json({ error: "name and a non-empty leadIds array are required" }, { status: 400 });
  }

  const { list, created, skipped } = await createListFromExistingLeads(auth.session.user.id, name.trim(), leadIds);
  return NextResponse.json({ list, created, skipped });
}
