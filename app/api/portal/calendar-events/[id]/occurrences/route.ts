import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import {
  cancelCalendarEventOccurrence,
  overrideCalendarEventOccurrence,
  parseCalendarEventInput,
  requireOwnPersonalCalendarEvent,
} from "@/lib/calendarEvents";

function parseOriginalStartAt(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Overrides a single occurrence of an agent's own recurring PERSONAL
 *  event — the series itself, and every other occurrence, is untouched. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const owned = await requireOwnPersonalCalendarEvent(id, guard.session.user.id);
  if (!owned) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const originalStartAt = parseOriginalStartAt(
    (body as Record<string, unknown> | null)?.originalStartAt,
  );
  if (!originalStartAt) {
    return NextResponse.json(
      { error: "A valid originalStartAt is required." },
      { status: 400 },
    );
  }

  const parsed = parseCalendarEventInput(body);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { title, description, link, phoneNumber, location, startAt, endAt, color } =
    parsed.data;
  await overrideCalendarEventOccurrence(id, originalStartAt, {
    title,
    description,
    link,
    phoneNumber,
    location,
    startAt,
    endAt,
    color,
  });
  return NextResponse.json({ ok: true });
}

/** Skips a single occurrence of an agent's own recurring PERSONAL event. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const owned = await requireOwnPersonalCalendarEvent(id, guard.session.user.id);
  if (!owned) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const originalStartAt = parseOriginalStartAt(
    req.nextUrl.searchParams.get("originalStartAt"),
  );
  if (!originalStartAt) {
    return NextResponse.json(
      { error: "A valid originalStartAt is required." },
      { status: 400 },
    );
  }

  await cancelCalendarEventOccurrence(id, originalStartAt);
  return NextResponse.json({ ok: true });
}
