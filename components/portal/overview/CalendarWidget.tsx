"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { CalendarDays, ChevronLeft, ChevronRight, Layers, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useClickOutside } from "@/lib/useClickOutside";
import { MonthGrid } from "@/components/portal/overview/calendar/MonthGrid";
import { TimeGrid } from "@/components/portal/overview/calendar/TimeGrid";
import { TeamAvailabilityGrid } from "@/components/portal/overview/calendar/TeamAvailabilityGrid";
import {
  EventDetailsModal,
  type EventActionScope,
} from "@/components/portal/overview/calendar/EventDetailsModal";
import {
  EventFormModal,
  type CalendarEventFormValues,
} from "@/components/portal/overview/calendar/EventFormModal";
import { type CalendarOption } from "@/components/portal/overview/calendar/CalendarSelect";
import {
  addDays,
  expandOccurrences,
  formatTime,
  monthGridRange,
  startOfDay,
  startOfWeek,
  type CalendarEventRecord,
  type CalendarOccurrence,
} from "@/lib/calendarRecurrence";
import { shiftToZone, wallDateTimeToInstant } from "@/lib/timeZoneMath";

type View = "month" | "week" | "day" | "team";
// Which endpoint a create/edit/delete goes to — an agency event is always
// admin-only; a personal one always belongs to (and is only editable by)
// whoever owns it. Tracked alongside formTarget/detailsOccurrence rather
// than re-derived from them everywhere, since "creating a brand new
// personal event" has no occurrence to derive it from yet.
type EventScope = "AGENCY" | "PERSONAL";

function eventUrl(scope: EventScope, id?: string): string {
  const base =
    scope === "AGENCY"
      ? "/api/admin/calendar-events"
      : "/api/portal/calendar-events";
  return id ? `${base}/${id}` : base;
}

function parseEvent(raw: {
  id: string;
  title: string;
  description: string | null;
  link: string | null;
  phoneNumber: string | null;
  location: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  color: string;
  scope: "AGENCY" | "PERSONAL";
  ownerId: string | null;
  calendarId: string | null;
  calendarName: string;
  createdByName: string | null;
  recurrenceRule: CalendarEventRecord["recurrenceRule"];
  recurrenceEndAt: string | null;
  exceptions: {
    originalStartAt: string;
    cancelled: boolean;
    title: string | null;
    description: string | null;
    link: string | null;
    phoneNumber: string | null;
    location: string | null;
    startAt: string | null;
    endAt: string | null;
    color: string | null;
  }[];
}): CalendarEventRecord {
  return {
    ...raw,
    startAt: new Date(raw.startAt),
    endAt: new Date(raw.endAt),
    recurrenceEndAt: raw.recurrenceEndAt ? new Date(raw.recurrenceEndAt) : null,
    exceptions: raw.exceptions.map((ex) => ({
      ...ex,
      originalStartAt: new Date(ex.originalStartAt),
      startAt: ex.startAt ? new Date(ex.startAt) : null,
      endAt: ex.endAt ? new Date(ex.endAt) : null,
    })),
  };
}

/** The display copy of a fetched event — its time fields shifted into the
 *  viewer's chosen zone (see lib/timeZoneMath.ts) so every bit of grid
 *  math downstream (which day it lands on, where in a day column, its
 *  shown time) reads correctly with no zone-awareness of its own. Never
 *  used for editing — an edit needs the real, un-shifted event (see
 *  openEditForm below), since the create/edit form always works in the
 *  browser's own local time, independent of this viewing preference. */
function shiftEventToZone(
  event: CalendarEventRecord,
  timeZone?: string,
): CalendarEventRecord {
  if (!timeZone) return event;
  return {
    ...event,
    startAt: shiftToZone(event.startAt, timeZone),
    endAt: shiftToZone(event.endAt, timeZone),
    recurrenceEndAt: event.recurrenceEndAt
      ? shiftToZone(event.recurrenceEndAt, timeZone)
      : null,
    // originalStartAt has to shift the same way startAt/endAt do — it's
    // what expandOccurrences matches each exception against while
    // stepping through THIS (shifted) record's own series math, not the
    // server's original instant.
    exceptions: event.exceptions.map((ex) => ({
      ...ex,
      originalStartAt: shiftToZone(ex.originalStartAt, timeZone),
      startAt: ex.startAt ? shiftToZone(ex.startAt, timeZone) : null,
      endAt: ex.endAt ? shiftToZone(ex.endAt, timeZone) : null,
    })),
  };
}

function loadLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing / storage disabled — the toggle still works for
    // this session, it just won't be remembered across reloads.
  }
}

// How far out a search looks for a recurring series' own occurrences — wide
// enough to always find *some* real date to jump to (a weekly standup has
// one most weeks for the next 2 years), without expanding literally forever
// for a rule with no recurrenceEndAt.
const SEARCH_WINDOW_PAST_DAYS = 365 * 5;
const SEARCH_WINDOW_FUTURE_DAYS = 365 * 2;

/** The single occurrence of `event` to jump to for a search result: the
 *  soonest one on/after `today` if the series still has one, otherwise its
 *  most recent past occurrence — same "what would you actually mean by
 *  this" choice Google Calendar's own search makes. */
function nearestOccurrence(
  event: CalendarEventRecord,
  today: Date,
): CalendarOccurrence | null {
  const occurrences = expandOccurrences(
    [event],
    addDays(today, -SEARCH_WINDOW_PAST_DAYS),
    addDays(today, SEARCH_WINDOW_FUTURE_DAYS),
  );
  if (occurrences.length === 0) return null;
  return (
    occurrences.find((o) => o.occurrenceStart >= today) ??
    occurrences[occurrences.length - 1]
  );
}

/** Modeled on Google Calendar's own month/week/day views: month defaults,
 *  click through to week or day for the full time-grid. Shows every
 *  agency-wide event (admin-created training, company events) plus the
 *  viewer's own personal ones (their own additions, and anything Book of
 *  Business created for them — an appointment, a policy follow-up, an
 *  Annual Review). Used both as the Overview page's compact widget and as
 *  the full `/calendar` page (see `heading`/`defaultAddScope`). */
export function CalendarWidget({ heading = "Calendar" }: { heading?: string }) {
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  // Same scope the free/busy API itself enforces — an admin sees every
  // agent, a manager their own downline; a plain agent never sees this
  // view at all.
  const canSeeTeamAvailability = isAdmin || session?.user.role === "MANAGER";
  const userId = session?.user.id;

  const [events, setEvents] = useState<CalendarEventRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => new Date());

  // Which calendar "layers" are shown at once — same idea as Google
  // Calendar's own sidebar checklist. "AGENCY" (the built-in default) and
  // "PERSONAL" (My Events) always exist; every named Calendar (see the
  // Calendar model's own doc comment) adds one more, keyed `cal:<id>` — a
  // viewer hiding "New Agent Training" once they've graduated it still
  // keeps the rest of the shared calendar. Stores the HIDDEN set, not the
  // visible one, so a newly created Calendar defaults to visible for every
  // viewer without needing its key seeded anywhere. Remembered per-browser,
  // same as the Contacts page remembers its own column/page-size prefs.
  const [calendars, setCalendars] = useState<CalendarOption[]>([]);
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(
    () => new Set(loadLocal<string[]>("calendar.hiddenLayers", [])),
  );
  const [showCalendarsMenu, setShowCalendarsMenu] = useState(false);
  const calendarsMenuRef = useRef<HTMLDivElement>(null);
  useClickOutside(calendarsMenuRef, showCalendarsMenu, () => setShowCalendarsMenu(false));
  // Creating a Calendar straight from this menu (admin-only, same endpoint
  // the event form's own picker uses) — the obvious place to look for it,
  // same as Google Calendar's own "My calendars" list has its own add
  // control, rather than only being reachable by opening an event first.
  const [addingCalendar, setAddingCalendar] = useState(false);
  const [newCalendarName, setNewCalendarName] = useState("");

  async function createCalendarFromMenu() {
    const name = newCalendarName.trim();
    if (!name) return;
    const res = await fetch("/api/admin/calendars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const data = await res.json();
      setCalendars((prev) =>
        prev.some((c) => c.id === data.calendar.id) ? prev : [...prev, data.calendar],
      );
    }
    setAddingCalendar(false);
    setNewCalendarName("");
  }

  async function renameCalendar(id: string, currentName: string) {
    const name = window.prompt("Rename calendar:", currentName)?.trim();
    if (!name || name === currentName) return;
    const res = await fetch(`/api/admin/calendars/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const data = await res.json();
      setCalendars((prev) => prev.map((c) => (c.id === id ? data.calendar : c)));
    } else {
      const data = await res.json().catch(() => null);
      window.alert(data?.error ?? "Failed to rename calendar.");
    }
  }

  // Deleting a named Calendar never deletes its events — they fall back to
  // the built-in Agency calendar (see CalendarEvent.calendarId's own doc
  // comment) — so this never needs a "move events first" confirmation step.
  async function deleteCalendar(id: string, name: string) {
    if (!window.confirm(`Delete the "${name}" calendar? Its events move to the main Agency calendar.`))
      return;
    const res = await fetch(`/api/admin/calendars/${id}`, { method: "DELETE" });
    if (res.ok) {
      setCalendars((prev) => prev.filter((c) => c.id !== id));
      setHiddenLayers((prev) => {
        if (!prev.has(`cal:${id}`)) return prev;
        const next = new Set(prev);
        next.delete(`cal:${id}`);
        saveLocal("calendar.hiddenLayers", [...next]);
        return next;
      });
      loadEvents();
    } else {
      const data = await res.json().catch(() => null);
      window.alert(data?.error ?? "Failed to delete calendar.");
    }
  }

  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  useClickOutside(searchRef, showSearchResults, () => setShowSearchResults(false));

  function layerKeyFor(event: CalendarEventRecord): string {
    if (event.scope === "PERSONAL") return "PERSONAL";
    return event.calendarId ? `cal:${event.calendarId}` : "AGENCY";
  }

  const layers = useMemo(
    () => [
      { key: "AGENCY", label: "Agency" },
      { key: "PERSONAL", label: "My Events" },
      ...calendars.map((c) => ({ key: `cal:${c.id}`, label: c.name })),
    ],
    [calendars],
  );

  function toggleLayer(key: string) {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveLocal("calendar.hiddenLayers", [...next]);
      return next;
    });
  }

  const [detailsOccurrence, setDetailsOccurrence] =
    useState<CalendarOccurrence | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formScope, setFormScope] = useState<EventScope>("PERSONAL");
  const [formTarget, setFormTarget] = useState<CalendarEventRecord | null>(
    null,
  );
  // Non-null = the form is editing just this one occurrence of formTarget
  // (a single-occurrence override, see CalendarEventException) rather than
  // the whole series. Always null when creating a brand new event.
  const [formOccurrence, setFormOccurrence] =
    useState<CalendarOccurrence | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Undefined (not set on Profile) means every shift below is a no-op —
  // the original, unchanged behavior (browser-local throughout) for anyone
  // without a Profile zone set.
  const [timeZone, setTimeZone] = useState<string | undefined>(undefined);

  function loadEvents() {
    fetch("/api/portal/calendar-events")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.events) setEvents(data.events.map(parseEvent));
      })
      .catch(() => setError("Failed to load the calendar."));
  }

  function loadCalendars() {
    fetch("/api/portal/calendars")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setCalendars(data?.calendars ?? []))
      .catch(() => {});
  }

  useEffect(() => {
    loadEvents();
    loadCalendars();
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setTimeZone(data?.profile?.timeZone || undefined))
      .catch(() => {});
  }, []);
  // `anchor` starts as a real "now" (set above, before Profile has loaded)
  // — once timeZone actually comes in, re-anchor to the shifted equivalent
  // of wherever it currently points (initially "now," or wherever the
  // viewer already navigated to in the brief window before this ran).
  // Only ever fires once, on the transition from no zone known yet to
  // whatever Profile has; timeZone never changes again within this
  // component's lifetime otherwise.
  useEffect(() => {
    if (timeZone) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAnchor((prev) => shiftToZone(prev, timeZone));
    }
  }, [timeZone]);

  // Every other date this component and everything under it deals with —
  // `anchor`, `range`, `days`, `today` — lives in this same "shifted"
  // space once timeZone is known (see lib/timeZoneMath.ts), which is what
  // makes startOfWeek/startOfDay/addDays/monthGridRange/expandOccurrences
  // below, and every day/time read in MonthGrid and TimeGrid, correctly
  // zone-aware with no changes of their own — they only ever need to read
  // a Date's own local fields, and those fields are already right.
  const shiftedEvents = useMemo(
    () => events?.map((e) => shiftEventToZone(e, timeZone)) ?? null,
    [events, timeZone],
  );
  const today = useMemo(() => shiftToZone(new Date(), timeZone), [timeZone]);

  const range = useMemo(() => {
    if (view === "month") return monthGridRange(anchor);
    if (view === "week") {
      const start = startOfWeek(anchor);
      return { start, end: addDays(start, 7) };
    }
    const start = startOfDay(anchor);
    return { start, end: addDays(start, 1) };
  }, [view, anchor]);

  const occurrences = useMemo(
    () =>
      shiftedEvents
        ? expandOccurrences(
            shiftedEvents.filter((e) => !hiddenLayers.has(layerKeyFor(e))),
            range.start,
            range.end,
          )
        : [],
    [shiftedEvents, range, hiddenLayers],
  );

  const days = useMemo(() => {
    if (view === "day") return [startOfDay(anchor)];
    const start = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [view, anchor]);

  // Same calendars currently visible via the Calendars layer toggle — a
  // hidden layer's events stay un-searchable, consistent with it being
  // hidden everywhere else in the widget. Sorted by closeness to today
  // (either direction) so the most likely-intended occurrence of a
  // same-titled recurring series surfaces first.
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !shiftedEvents) return [];
    return shiftedEvents
      .filter(
        (e) =>
          !hiddenLayers.has(layerKeyFor(e)) &&
          (e.title.toLowerCase().includes(q) ||
            e.description?.toLowerCase().includes(q) ||
            e.location?.toLowerCase().includes(q)),
      )
      .map((event) => ({ event, occurrence: nearestOccurrence(event, today) }))
      .filter(
        (m): m is { event: CalendarEventRecord; occurrence: CalendarOccurrence } =>
          !!m.occurrence,
      )
      .sort(
        (a, b) =>
          Math.abs(a.occurrence.occurrenceStart.getTime() - today.getTime()) -
          Math.abs(b.occurrence.occurrenceStart.getTime() - today.getTime()),
      )
      .slice(0, 8);
  }, [searchQuery, shiftedEvents, hiddenLayers, today]);

  function jumpToSearchResult(occurrence: CalendarOccurrence) {
    setAnchor(occurrence.occurrenceStart);
    setView("day");
    setDetailsOccurrence(occurrence);
    setSearchQuery("");
    setShowSearchResults(false);
  }

  function step(direction: 1 | -1) {
    if (view === "month") {
      setAnchor((d) => new Date(d.getFullYear(), d.getMonth() + direction, 1));
    } else if (view === "week") {
      setAnchor((d) => addDays(d, 7 * direction));
    } else {
      setAnchor((d) => addDays(d, direction));
    }
  }

  function goToDay(date: Date) {
    setAnchor(date);
    setView("day");
  }

  function openOccurrence(occurrence: CalendarOccurrence) {
    setDetailsOccurrence(occurrence);
  }

  // Can the viewer manage (edit/delete) this occurrence at all? An admin
  // managing an agency event, or anyone managing their own personal one —
  // never another agent's personal event, never an agency event as a
  // non-admin.
  const canManageOccurrence = (occ: CalendarOccurrence) =>
    occ.scope === "AGENCY" ? isAdmin : occ.ownerId === userId;

  function openCreateForm(scope: EventScope) {
    setFormScope(scope);
    setFormTarget(null);
    setFormOccurrence(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(actionScope: EventActionScope) {
    if (!detailsOccurrence || !canManageOccurrence(detailsOccurrence)) return;
    setFormScope(detailsOccurrence.scope);
    // The raw (un-shifted) record, not detailsOccurrence itself — editing
    // the whole series always works in the browser's own local time (same
    // as creating always has), independent of the viewing-zone preference
    // that detailsOccurrence's times have already been shifted through.
    // Still needed even for a single-occurrence edit, as the thing
    // formOccurrence is an override OF.
    const raw = events?.find((e) => e.id === detailsOccurrence.id);
    setFormTarget(raw ?? detailsOccurrence);
    setFormOccurrence(actionScope === "occurrence" ? detailsOccurrence : null);
    setDetailsOccurrence(null);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleDelete(actionScope: EventActionScope) {
    if (!detailsOccurrence || !canManageOccurrence(detailsOccurrence)) return;
    if (
      actionScope === "series" &&
      !window.confirm(
        `Delete "${detailsOccurrence.title}"? This removes every upcoming occurrence.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    const url =
      actionScope === "occurrence"
        ? `${eventUrl(detailsOccurrence.scope, detailsOccurrence.id)}/occurrences?originalStartAt=${encodeURIComponent(detailsOccurrence.originalOccurrenceStart.toISOString())}`
        : eventUrl(detailsOccurrence.scope, detailsOccurrence.id);
    const res = await fetch(url, { method: "DELETE" });
    setDeleting(false);
    if (res.ok) {
      setDetailsOccurrence(null);
      loadEvents();
    }
  }

  async function handleSubmit(values: CalendarEventFormValues) {
    setSaving(true);
    setFormError(null);

    // `values.startAt`/`endAt` come straight out of the form, which always
    // shows/accepts times in this component's "shifted" display space
    // (same as detailsOccurrence.occurrenceStart/End, which is what the
    // form was pre-filled from for a single-occurrence edit) — convert
    // back to a real instant the same way handleReschedule does, since a
    // whole-series edit skips this (it's seeded from the raw, unshifted
    // record instead, so its own ISO strings are already real instants).
    const url = formOccurrence
      ? `${eventUrl(formScope, formTarget?.id)}/occurrences`
      : eventUrl(formScope, formTarget?.id);
    const body = formOccurrence
      ? {
          ...values,
          startAt: toRealInstant(new Date(values.startAt)).toISOString(),
          endAt: toRealInstant(new Date(values.endAt)).toISOString(),
          originalStartAt: formOccurrence.originalOccurrenceStart.toISOString(),
        }
      : values;

    const res = await fetch(url, {
      method: formOccurrence ? "PATCH" : formTarget ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (res.ok) {
      setFormOpen(false);
      loadEvents();
      loadCalendars();
    } else {
      const data = await res.json().catch(() => null);
      setFormError(data?.error ?? "Failed to save the event.");
    }
  }

  // `newStart`/`newEnd` come from the grid's own drag/resize math, in this
  // component's "shifted" display space (same as occurrence.occurrenceStart/
  // End) — their own local fields already ARE the intended wall-clock
  // reading, so converting back to a real instant means asking "what
  // instant reads as these exact fields in the viewer's zone," not
  // re-shifting the Date itself (which would double-shift it; see
  // wallDateTimeToInstant's own doc comment).
  function toRealInstant(d: Date): Date {
    if (!timeZone) return d;
    return wallDateTimeToInstant(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      timeZone,
    );
  }

  async function handleReschedule(
    occurrence: CalendarOccurrence,
    newStart: Date,
    newEnd: Date,
  ) {
    if (!canManageOccurrence(occurrence)) return;
    const raw = events?.find((e) => e.id === occurrence.id);
    if (!raw) return;

    const realStart = toRealInstant(newStart);
    const realEnd = toRealInstant(newEnd);

    // Optimistic — the grid already shows the dragged/resized position
    // live during the gesture; this just keeps it there after release
    // instead of snapping back until the refetch below would otherwise
    // land, then corrects if the save actually failed.
    setEvents(
      (prev) =>
        prev?.map((e) =>
          e.id === raw.id ? { ...e, startAt: realStart, endAt: realEnd } : e,
        ) ?? prev,
    );

    const res = await fetch(eventUrl(occurrence.scope, occurrence.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: raw.title,
        description: raw.description,
        link: raw.link,
        phoneNumber: raw.phoneNumber,
        location: raw.location,
        startAt: realStart.toISOString(),
        endAt: realEnd.toISOString(),
        allDay: raw.allDay,
        color: raw.color,
        calendarId: raw.calendarId,
        recurrenceRule: raw.recurrenceRule,
        recurrenceEndAt: raw.recurrenceEndAt
          ? raw.recurrenceEndAt.toISOString()
          : null,
      }),
    });
    if (!res.ok) {
      loadEvents();
    }
  }

  const headerLabel = useMemo(() => {
    if (view === "month") {
      return anchor.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
    }
    if (view === "week") {
      // Always "Mon D – Mon D" — abbreviated month on both ends even
      // within the same month, per spec (e.g. "Nov 23 – Nov 29"), not
      // just when the week spans two different months.
      const start = startOfWeek(anchor);
      const end = addDays(start, 6);
      const startLabel = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const endLabel = end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const yearSuffix =
        start.getFullYear() !== end.getFullYear() ? ` ${end.getFullYear()}` : "";
      return `${startLabel} – ${endLabel}${yearSuffix}`;
    }
    return anchor.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }, [view, anchor]);

  return (
    <Card className="flex flex-col p-5">
      <CardHeader className="flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays
            className="h-[18px] w-[18px]"
            style={{ color: "var(--copper-metal-hi)" }}
          />
          <CardTitle className="text-[15.5px]">{heading}</CardTitle>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => openCreateForm("AGENCY")}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Agency Event
            </Button>
          )}
          <Button type="button" onClick={() => openCreateForm("PERSONAL")}>
            <Plus className="h-3.5 w-3.5" />
            Add My Event
          </Button>
          <div className="relative" ref={searchRef}>
            <div className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchResults(true);
                }}
                onFocus={() => setShowSearchResults(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchResults[0]) {
                    jumpToSearchResult(searchResults[0].occurrence);
                  } else if (e.key === "Escape") {
                    setShowSearchResults(false);
                  }
                }}
                placeholder="Search events"
                className="w-28 bg-transparent text-[12px] text-foreground placeholder:text-muted focus:outline-none sm:w-36"
              />
            </div>
            {showSearchResults && searchQuery.trim() && (
              <div className="absolute top-full left-0 z-20 mt-1 max-h-80 w-64 overflow-y-auto rounded-lg border border-border bg-surface p-1.5 shadow-xl">
                {searchResults.length === 0 ? (
                  <p className="px-2 py-1.5 text-xs text-muted">No matching events.</p>
                ) : (
                  searchResults.map(({ event, occurrence }) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => jumpToSearchResult(occurrence)}
                      className="flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface2"
                    >
                      <span className="truncate text-[13px] font-medium text-foreground">
                        {event.title}
                      </span>
                      <span className="text-[11px] text-muted">
                        {occurrence.occurrenceStart.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                        {!event.allDay && ` · ${formatTime(occurrence.occurrenceStart)}`}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="relative" ref={calendarsMenuRef}>
            <button
              type="button"
              onClick={() => setShowCalendarsMenu((s) => !s)}
              className="font-condensed flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] text-muted uppercase transition-colors hover:text-foreground"
            >
              <Layers className="h-3.5 w-3.5" />
              Calendars
            </button>
            {showCalendarsMenu && (
              <div className="absolute top-full left-0 z-20 mt-1 w-56 space-y-2 rounded-lg border border-border bg-surface p-3 shadow-xl">
                {layers.map((layer) => {
                  const calendarId = layer.key.startsWith("cal:") ? layer.key.slice(4) : null;
                  return (
                    <div key={layer.key} className="flex items-center gap-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm text-foreground">
                        <input
                          type="checkbox"
                          checked={!hiddenLayers.has(layer.key)}
                          onChange={() => toggleLayer(layer.key)}
                        />
                        <span className="truncate">{layer.label}</span>
                      </label>
                      {isAdmin && calendarId && (
                        <div className="flex shrink-0 items-center gap-1 text-muted">
                          <button
                            type="button"
                            onClick={() => renameCalendar(calendarId, layer.label)}
                            aria-label={`Rename ${layer.label}`}
                            title="Rename"
                            className="hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCalendar(calendarId, layer.label)}
                            aria-label={`Delete ${layer.label}`}
                            title="Delete"
                            className="hover:text-red-light"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {isAdmin &&
                  (addingCalendar ? (
                    <div className="flex items-center gap-1.5 border-t border-border pt-2">
                      <Input
                        autoFocus
                        value={newCalendarName}
                        onChange={(e) => setNewCalendarName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            createCalendarFromMenu();
                          }
                          if (e.key === "Escape") setAddingCalendar(false);
                        }}
                        placeholder="New calendar name"
                        className="flex-1 text-sm"
                      />
                      <button
                        type="button"
                        onClick={createCalendarFromMenu}
                        className="font-condensed shrink-0 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingCalendar(true)}
                      className="font-condensed flex items-center gap-1.5 border-t border-border pt-2 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New Calendar
                    </button>
                  ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
            {(canSeeTeamAvailability ? (["month", "week", "day", "team"] as const) : (["month", "week", "day"] as const)).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`font-condensed rounded-md px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] uppercase transition-colors ${
                  view === v
                    ? "bg-surface2 text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          {view !== "team" && (
            <>
              <button
                type="button"
                onClick={() => setAnchor(shiftToZone(new Date(), timeZone))}
                className="font-condensed rounded-md border border-border px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] text-muted uppercase transition-colors hover:text-foreground"
              >
                Today
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <p className="font-condensed min-w-[150px] text-center text-[13px] font-bold tracking-wide text-foreground uppercase">
                  {headerLabel}
                </p>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </CardHeader>

      {view === "team" ? (
        <TeamAvailabilityGrid />
      ) : error ? (
        <p className="text-sm text-red-light">{error}</p>
      ) : !events ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : view === "month" ? (
        <MonthGrid
          monthAnchor={anchor}
          occurrences={occurrences}
          onDayClick={goToDay}
          onEventClick={openOccurrence}
          today={today}
          canManage={canManageOccurrence}
          onReschedule={handleReschedule}
        />
      ) : (
        <TimeGrid
          days={days}
          occurrences={occurrences}
          onEventClick={openOccurrence}
          today={today}
          timeZone={timeZone}
          canManage={canManageOccurrence}
          onReschedule={handleReschedule}
        />
      )}

      <EventDetailsModal
        occurrence={detailsOccurrence}
        onClose={() => setDetailsOccurrence(null)}
        canManage={
          !!detailsOccurrence && canManageOccurrence(detailsOccurrence)
        }
        onEdit={openEditForm}
        onDelete={handleDelete}
        deleting={deleting}
      />

      <EventFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        event={formTarget}
        editingOccurrence={formOccurrence}
        initialDate={anchor}
        scope={formScope}
        onSubmit={handleSubmit}
        saving={saving}
        error={formError}
      />
    </Card>
  );
}
