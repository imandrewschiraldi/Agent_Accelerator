import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_NAME = 60;

// Renaming a named Calendar layer — admin-only, same as creating one.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.calendar.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Calendar not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const name =
    typeof (body as { name?: unknown })?.name === "string"
      ? (body as { name: string }).name.trim().slice(0, MAX_NAME)
      : "";
  if (!name) {
    return NextResponse.json({ error: "A calendar name is required." }, { status: 400 });
  }

  const duplicate = await db.calendar.findFirst({
    where: { id: { not: id }, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json({ error: "A calendar with that name already exists." }, { status: 400 });
  }

  const calendar = await db.calendar.update({
    where: { id },
    data: { name },
    select: { id: true, name: true },
  });
  return NextResponse.json({ calendar });
}

// Deleting a named Calendar never deletes the events filed under it — see
// CalendarEvent.calendarId's own doc comment: onDelete: SetNull falls them
// back to the built-in Agency calendar, so this is always safe to do.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.calendar.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Calendar not found" }, { status: 404 });
  }

  const eventCount = await db.calendarEvent.count({ where: { calendarId: id } });

  await db.calendar.delete({ where: { id } });
  return NextResponse.json({ ok: true, eventsMovedToAgency: eventCount });
}
