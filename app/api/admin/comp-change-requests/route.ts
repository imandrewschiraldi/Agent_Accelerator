import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Every PENDING manager-initiated commission level change, for the admin
 *  approval queue on the Hierarchy page. */
export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const requests = await db.pendingCompChangeRequest.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      fromCompLevel: true,
      toCompLevel: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
      requestedBy: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ requests });
}
