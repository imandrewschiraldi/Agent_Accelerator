import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_NAME = 60;

/** Admin-only: add a new named Calendar layer (e.g. "New Agent Training")
 *  that an AGENCY event can be filed under — created inline from the
 *  calendar event form's own picker (see CalendarSelect), same "+ Add my
 *  own…" pattern OptionSelect already uses for Lead Type/Source. */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const name =
    typeof (body as { name?: unknown })?.name === "string"
      ? (body as { name: string }).name.trim().slice(0, MAX_NAME)
      : "";
  if (!name) {
    return NextResponse.json({ error: "A calendar name is required." }, { status: 400 });
  }

  const existing = await db.calendar.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true, name: true },
  });
  if (existing) return NextResponse.json({ calendar: existing });

  const calendar = await db.calendar.create({
    data: { name },
    select: { id: true, name: true },
  });
  return NextResponse.json({ calendar });
}
