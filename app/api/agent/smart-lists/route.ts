import { NextRequest, NextResponse } from "next/server";
import { requireAgent } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { SmartListScope } from "@prisma/client";

const VALID_SCOPES = new Set(Object.values(SmartListScope));

function parseScope(raw: string | null): SmartListScope {
  // Omitted entirely by every pre-existing caller (the Contacts page never
  // sent one before this field existed) — defaulting to CONTACTS keeps
  // those callers working unchanged rather than requiring every one of
  // them to start passing it.
  return raw && VALID_SCOPES.has(raw as SmartListScope) ? (raw as SmartListScope) : "CONTACTS";
}

// Each agent's own saved views (Contacts' "Smart Lists" tab bar, or Book of
// Business's own per-phase lists — see `scope`), plus any other agent's
// views marked Global/Shared — a Global list's filter/column/sort preset is
// visible to everyone, but still only ever queries the viewing agent's own
// leads/policies (see SmartList's own doc comment in schema.prisma); only
// the owner can rename/edit/delete it (enforced in the routes below).
export async function GET(req: NextRequest) {
  const guard = await requireAgent();
  if ("error" in guard) return guard.error;

  const scope = parseScope(new URL(req.url).searchParams.get("scope"));
  const smartLists = await db.smartList.findMany({
    where: { scope, OR: [{ ownerId: guard.session.user.id }, { isGlobal: true }] },
    orderBy: { order: "asc" },
  });
  return NextResponse.json({
    smartLists: smartLists.map((s) => ({ ...s, isOwner: s.ownerId === guard.session.user.id })),
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireAgent();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  const scope = parseScope(typeof body?.scope === "string" ? body.scope : null);

  const ownerId = guard.session.user.id;
  const maxOrder = await db.smartList.aggregate({
    where: { ownerId, scope },
    _max: { order: true },
  });

  const smartList = await db.smartList.create({
    data: {
      ownerId,
      name,
      scope,
      filterConditions: body?.filterConditions ?? { logic: "AND", conditions: [] },
      visibleColumns: Array.isArray(body?.visibleColumns) ? body.visibleColumns : [],
      sortConfig: body?.sortConfig ?? undefined,
      pageSize: typeof body?.pageSize === "number" ? body.pageSize : 20,
      order: (maxOrder._max.order ?? 0) + 1,
      isGlobal: body?.isGlobal === true,
    },
  });
  return NextResponse.json({ smartList }, { status: 201 });
}
