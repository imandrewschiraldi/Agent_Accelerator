import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { createListFromCsv } from "@/lib/outbound/listIngest";
import type { ColumnMap } from "@/lib/outbound/contactIngest";

export async function GET() {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const lists = await db.contactList.findMany({
    where: { agentId: auth.session.user.id },
    include: { _count: { select: { contacts: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ lists });
}

export async function POST(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const name = body?.name as string | undefined;
  const csvText = body?.csvText as string | undefined;
  const columnMap = body?.columnMap as ColumnMap | undefined;
  if (!name?.trim() || !csvText || !columnMap) {
    return NextResponse.json({ error: "name, csvText, and columnMap are required" }, { status: 400 });
  }

  const { list, created, skipped } = await createListFromCsv(auth.session.user.id, name.trim(), csvText, columnMap);
  return NextResponse.json({ list, created, skipped });
}
