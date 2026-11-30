import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Every named Calendar (e.g. "New Agent Training") a viewer can toggle on
 *  the Calendars layer menu, beyond the two built-in ones (Agency, My
 *  Events) that aren't real rows — see the Calendar model's own doc
 *  comment. Read-only here; creating one is admin-only (see
 *  /api/admin/calendars). */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const calendars = await db.calendar.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return NextResponse.json({ calendars });
}
