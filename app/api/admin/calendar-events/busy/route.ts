import { NextRequest, NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { getDownlineIds } from "@/lib/hierarchy";
import { expandOccurrences, type CalendarEventRecord } from "@/lib/calendarRecurrence";

/** Free/busy for a manager/admin's own team, over the requested range —
 *  busy BLOCKS only (start/end), never a title or any other event detail,
 *  even for an admin: this is for seeing who's open to schedule around,
 *  not a window into everyone's personal calendar content. An admin sees
 *  every active agent; a manager sees their own downline (same scoping
 *  the Agency Hall of Fame track already uses). Every AGENCY event blocks
 *  everyone in scope equally, on top of each agent's own PERSONAL ones. */
export async function GET(req: NextRequest) {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const startParam = searchParams.get("start");
  const endParam = searchParams.get("end");
  const start = startParam ? new Date(startParam) : null;
  const end = endParam ? new Date(endParam) : null;
  if (!start || Number.isNaN(start.getTime()) || !end || Number.isNaN(end.getTime())) {
    return NextResponse.json({ error: "A valid start and end are required." }, { status: 400 });
  }

  const isAdmin = guard.session.user.role === "ADMIN";
  const scopeIds = isAdmin
    ? null
    : await getDownlineIds(guard.session.user.id);

  const agents = await db.user.findMany({
    where: {
      active: true,
      role: { in: ["AGENT", "MANAGER"] },
      ...(scopeIds ? { id: { in: scopeIds } } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const agentIds = agents.map((a) => a.id);

  const [personalEvents, agencyEvents] = await Promise.all([
    db.calendarEvent.findMany({
      where: {
        scope: "PERSONAL",
        allDay: false,
        ownerId: { in: agentIds },
        OR: [{ recurrenceRule: { not: null } }, { startAt: { lte: end }, endAt: { gte: start } }],
      },
      select: {
        id: true,
        ownerId: true,
        startAt: true,
        endAt: true,
        allDay: true,
        color: true,
        scope: true,
        recurrenceRule: true,
        recurrenceEndAt: true,
        exceptions: {
          select: {
            originalStartAt: true,
            cancelled: true,
            title: true,
            description: true,
            link: true,
            phoneNumber: true,
            location: true,
            startAt: true,
            endAt: true,
            color: true,
          },
        },
      },
    }),
    db.calendarEvent.findMany({
      where: {
        scope: "AGENCY",
        allDay: false,
        OR: [{ recurrenceRule: { not: null } }, { startAt: { lte: end }, endAt: { gte: start } }],
      },
      select: {
        id: true,
        ownerId: true,
        startAt: true,
        endAt: true,
        allDay: true,
        color: true,
        scope: true,
        recurrenceRule: true,
        recurrenceEndAt: true,
        exceptions: {
          select: {
            originalStartAt: true,
            cancelled: true,
            title: true,
            description: true,
            link: true,
            phoneNumber: true,
            location: true,
            startAt: true,
            endAt: true,
            color: true,
          },
        },
      },
    }),
  ]);

  // expandOccurrences needs the full CalendarEventRecord shape — title etc.
  // are never read by it, so blank placeholders are fine; they (and every
  // other event detail) never make it into this route's response either
  // way, by design.
  const withPlaceholders = (
    rows: typeof personalEvents,
  ): (CalendarEventRecord & { ownerId: string | null })[] =>
    rows.map((r) => ({
      ...r,
      title: "",
      description: null,
      link: null,
      phoneNumber: null,
      location: null,
      calendarId: null,
      calendarName: "",
      createdByName: null,
    }));

  const personalOccurrences = expandOccurrences(withPlaceholders(personalEvents), start, end);
  const agencyOccurrences = expandOccurrences(withPlaceholders(agencyEvents), start, end);
  const agencyBlocks = agencyOccurrences.map((occ) => ({
    start: occ.occurrenceStart.toISOString(),
    end: occ.occurrenceEnd.toISOString(),
  }));

  const busyByAgent = new Map<string, { start: string; end: string }[]>();
  for (const agentId of agentIds) busyByAgent.set(agentId, [...agencyBlocks]);
  for (const occ of personalOccurrences) {
    if (!occ.ownerId) continue;
    busyByAgent.get(occ.ownerId)?.push({
      start: occ.occurrenceStart.toISOString(),
      end: occ.occurrenceEnd.toISOString(),
    });
  }

  return NextResponse.json({
    agents: agents.map((a) => ({
      id: a.id,
      name: a.name,
      busy: busyByAgent.get(a.id) ?? [],
    })),
  });
}
