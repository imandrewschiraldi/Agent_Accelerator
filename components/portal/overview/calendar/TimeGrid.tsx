"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatEventRange,
  formatTime,
  isSameDay,
  startOfDay,
  type CalendarOccurrence,
} from "@/lib/calendarRecurrence";
import { PIPELINE_STAGE_COLOR_CLASSES } from "@/lib/pipelineStageColors";
import { shiftToZone, zonedWallTimeToInstant } from "@/lib/timeZoneMath";

function barClass(color: string): string {
  return (
    PIPELINE_STAGE_COLOR_CLASSES[
      color as keyof typeof PIPELINE_STAGE_COLOR_CLASSES
    ]?.bar ?? PIPELINE_STAGE_COLOR_CLASSES.copper.bar
  );
}

const HOUR_HEIGHT = 48; // px
// The business day starts at 8am Eastern — the agency's own reference
// zone — not 8am in whatever zone the viewer happens to be displaying.
// A Mountain-time agent's grid starts at 6am (their own clock) because
// that's when it's 8am in New York, not at 8am Mountain.
const BUSINESS_START_HOUR_ET = 8;
const EASTERN_ZONE = "America/New_York";

/** What hour, on a wall clock in `timeZone`, 8am Eastern reads as right
 *  now — e.g. 6 for Mountain, 8 for Eastern itself. `timeZone` undefined
 *  means "no Profile zone chosen," the same convention used everywhere
 *  else in the Calendar (CalendarWidget's shiftToZone no-ops in that
 *  case) — shiftToZone then hands back the real Eastern-8am instant
 *  unchanged, and reading its hour in THIS runtime (the viewer's own
 *  browser) is exactly the existing "browser-local" fallback. Minutes are
 *  dropped (floored to the hour) since the grid's rows are whole hours —
 *  only matters for a zone offset from Eastern by a half hour, which
 *  doesn't include any continental US zone. */
function gridStartHour(timeZone?: string): number {
  const easternStart = zonedWallTimeToInstant(BUSINESS_START_HOUR_ET, 0, EASTERN_ZONE);
  return shiftToZone(easternStart, timeZone).getHours();
}

// The default visible window — 12 hours fits with no scrolling needed;
// the rest of the grid is still there below it for an evening event, just
// a scroll away instead of the default view.
const VISIBLE_HOURS = 12;
const VIEWPORT_HEIGHT = VISIBLE_HOURS * HOUR_HEIGHT;
// Drag/resize snap to the nearest quarter hour, and a resized event can
// never shrink below this — both match typical calendar-app behavior.
const SNAP_MINUTES = 15;
const MIN_DURATION_MINUTES = 15;
// How far the pointer has to move before a press counts as a drag rather
// than a click — same idea as dnd-kit's own activationConstraint elsewhere
// in this app (Book of Business's board view).
const DRAG_THRESHOLD_PX = 4;

type LaidOutOccurrence = {
  occurrence: CalendarOccurrence;
  leftPct: number;
  widthPct: number;
  // Stacking order within its cluster — a shorter event overlapping a
  // longer one renders in front of it (see layoutDay's own comment).
  zIndex: number;
};

type DragState = {
  occurrence: CalendarOccurrence;
  mode: "move" | "resize";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originalStart: Date;
  originalEnd: Date;
  moved: boolean;
  // Raw current pointer position, tracked every move — the floating ghost
  // follows these directly (plain pixel deltas from blockRect); the snapped
  // previewStart/End below are a separate, day/quarter-hour-aware
  // computation used for the actual reschedule and the ghost's time label.
  currentClientX: number;
  currentClientY: number;
  // Ghost-follows-pointer for "move" (computed from the block's own
  // starting rect + how far the pointer has traveled); "resize" instead
  // just grows/shrinks the real block in place, so these stay at the
  // pointer-down position for it.
  blockRect: DOMRect;
  previewStart: Date;
  previewEnd: Date;
};

function snapMinutes(raw: number): number {
  return Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
}

// How much of the block behind it each stacked overlapping event covers —
// a fixed look (not a per-pixel collision solve) matching the reference:
// the cluster's longest event stays a wide background block, and every
// shorter one overlapping it floats on top as a narrower, inset card,
// each one shifted a bit further left than the last so all their titles
// stay readable even three or four deep.
const BASE_WIDTH_PCT = 88;
const OVERLAY_WIDTH_PCT = 58;
const OVERLAY_RIGHT_INSET_PCT = 2;
const OVERLAY_CASCADE_PCT = 10;

/** Groups same-day events into overlap clusters (a connected run of
 *  mutually-touching events, via a sweep over events sorted by start — same
 *  idea as merging overlapping intervals, just tracking the group's running
 *  max end instead of merging into a single interval), then actually
 *  overlaps them on screen within each cluster — the longest event as a
 *  wide background card, every shorter overlapping one floating on top of
 *  it as a narrower, higher-stacked inset — rather than splitting them into
 *  side-by-side, non-overlapping columns. */
function layoutDay(dayOccurrences: CalendarOccurrence[]): LaidOutOccurrence[] {
  const sorted = [...dayOccurrences].sort(
    (a, b) => a.occurrenceStart.getTime() - b.occurrenceStart.getTime(),
  );

  const clusters: CalendarOccurrence[][] = [];
  let current: CalendarOccurrence[] = [];
  let currentEnd = -Infinity;
  for (const occurrence of sorted) {
    if (current.length > 0 && occurrence.occurrenceStart.getTime() >= currentEnd) {
      clusters.push(current);
      current = [];
      currentEnd = -Infinity;
    }
    current.push(occurrence);
    currentEnd = Math.max(currentEnd, occurrence.occurrenceEnd.getTime());
  }
  if (current.length > 0) clusters.push(current);

  const result: LaidOutOccurrence[] = [];
  for (const cluster of clusters) {
    if (cluster.length === 1) {
      result.push({ occurrence: cluster[0], leftPct: 0, widthPct: 100, zIndex: 0 });
      continue;
    }

    const byDuration = [...cluster].sort(
      (a, b) =>
        b.occurrenceEnd.getTime() -
        b.occurrenceStart.getTime() -
        (a.occurrenceEnd.getTime() - a.occurrenceStart.getTime()),
    );
    const [base, ...overlapping] = byDuration;
    result.push({ occurrence: base, leftPct: 0, widthPct: BASE_WIDTH_PCT, zIndex: 0 });
    overlapping.forEach((occurrence, i) => {
      const rightInset = OVERLAY_RIGHT_INSET_PCT + i * OVERLAY_CASCADE_PCT;
      result.push({
        occurrence,
        leftPct: Math.max(0, 100 - OVERLAY_WIDTH_PCT - rightInset),
        widthPct: OVERLAY_WIDTH_PCT,
        zIndex: i + 1,
      });
    });
  }
  return result;
}

// No timeZone parameter here — `date` has already been shifted into the
// viewer's chosen zone once, upstream (see lib/timeZoneMath.ts), so its
// own local fields are already correct.
function minutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** "GMT-5"/"GMT+1" — matches the reference screenshots' own corner label
 *  exactly (Intl's "shortOffset" form), computed from the viewer's chosen
 *  zone when they've set one, their own browser otherwise. */
function gmtOffsetLabel(timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZoneName: "shortOffset",
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(new Date());
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
}

function EventBlock({
  laid,
  onClick,
  canManage,
  onDragStart,
  onResizeStart,
  // True in day view (a single full-width column) — enough room to show
  // title, time, and the link all on one line, same as the reference
  // screenshot's day view. Week view's narrow columns stay compact
  // (truncated title, time only when the block's tall enough for a second
  // line).
  detailed,
  // Live preview during a "resize" drag of THIS block — null otherwise, and
  // never set for a "move" drag (that one renders as a separate floating
  // ghost instead, see TimeGrid's own return below).
  resizePreviewEnd,
  // What hour the grid's own top row is (8am Eastern, converted into
  // whichever zone `occurrence` has already been shifted into — see
  // gridStartHour above) — passed down rather than read off a module
  // constant since it depends on the viewer's own zone.
  startHour,
}: {
  laid: LaidOutOccurrence;
  onClick: () => void;
  canManage: boolean;
  onDragStart: (e: React.PointerEvent, occurrence: CalendarOccurrence) => void;
  onResizeStart: (e: React.PointerEvent, occurrence: CalendarOccurrence) => void;
  detailed: boolean;
  resizePreviewEnd: Date | null;
  startHour: number;
}) {
  const { occurrence, leftPct, widthPct, zIndex } = laid;
  const top =
    ((minutesSinceMidnight(occurrence.occurrenceStart) - startHour * 60) / 60) * HOUR_HEIGHT;
  const effectiveEnd = resizePreviewEnd ?? occurrence.occurrenceEnd;
  const durationMinutes = Math.max(
    15,
    (effectiveEnd.getTime() - occurrence.occurrenceStart.getTime()) / 60000,
  );
  const height = (durationMinutes / 60) * HOUR_HEIGHT;

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={canManage ? (e) => onDragStart(e, occurrence) : undefined}
      className={`absolute overflow-hidden rounded-md text-left text-[11px] leading-tight shadow-sm transition-[filter] hover:brightness-110 ${zIndex > 0 ? "shadow-lg" : ""} ${canManage ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={{
        top,
        height,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        zIndex,
      }}
      title={occurrence.title}
    >
      {/* The metal-*-surface classes set position:relative (for their own
          ::after noise-texture overlay), which would otherwise fight
          Tailwind's own `absolute` utility class on whichever element also
          needs real absolute positioning (same class, same specificity —
          source order decides, and metal-*-surface isn't guaranteed to
          lose) collapsing it to a 0-height relative box. An inline style
          can't lose that fight, so the fill itself is positioned that way
          instead of via the `absolute inset-0` utility classes. */}
      <div
        style={{ position: "absolute", inset: 0 }}
        className={`${barClass(occurrence.color)} ${zIndex > 0 ? "border border-black/20" : ""}`}
      />
      <div className="relative px-1.5 py-0.5 text-black">
        {detailed ? (
          <span className="block truncate">
            <span className="font-bold">{occurrence.title}, </span>
            {formatTime(occurrence.occurrenceStart)}
            {occurrence.link && <>, {occurrence.link}</>}
          </span>
        ) : (
          <>
            <span className="block truncate font-bold">{occurrence.title}</span>
            {height > 32 && (
              <span className="block truncate text-black/70">
                {formatEventRange(occurrence.occurrenceStart, effectiveEnd)}
              </span>
            )}
          </>
        )}
      </div>
      {canManage && (
        <div
          onPointerDown={(e) => onResizeStart(e, occurrence)}
          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
        />
      )}
    </button>
  );
}

/** Shared by the week view (7 days) and day view (1 day) — a vertical
 *  hour-by-hour grid with events positioned/sized by time and packed into
 *  side-by-side columns where they overlap. */
export function TimeGrid({
  days,
  occurrences,
  onEventClick,
  today,
  timeZone,
  canManage,
  onReschedule,
}: {
  days: Date[];
  occurrences: CalendarOccurrence[];
  onEventClick: (occurrence: CalendarOccurrence) => void;
  // Passed down from CalendarWidget (already shifted into the viewer's
  // chosen zone, see lib/timeZoneMath.ts) rather than computed locally —
  // see MonthGrid's identical prop for why.
  today: Date;
  // Only used for the corner "GMT-5" offset label below, which legitimately
  // needs the real zone name (not a shifted Date) to ask "what offset does
  // this zone have right now."
  timeZone?: string;
  // Whether the viewer can drag/resize a given occurrence at all (an admin
  // managing an agency event, or anyone managing their own personal one).
  canManage: (occurrence: CalendarOccurrence) => boolean;
  // New start/end are in this component's own "shifted" display space,
  // same as every other date here — CalendarWidget converts back to a
  // real instant before saving.
  onReschedule: (occurrence: CalendarOccurrence, newStart: Date, newEnd: Date) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dayColumnRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  // A drag that just ended still fires a native "click" on the same button
  // right after pointerup — swallow exactly that one rather than reopening
  // the details modal the drag was never meant to trigger.
  const justDraggedRef = useRef(false);

  // Recomputed only when the viewer's own zone changes, not on every
  // render — the underlying Eastern-8am instant doesn't move within a
  // session (see gridStartHour's own doc comment on DST).
  const startHour = useMemo(() => gridStartHour(timeZone), [timeZone]);
  const HOURS = useMemo(
    () => Array.from({ length: 24 - startHour }, (_, i) => i + startHour),
    [startHour],
  );

  useEffect(() => {
    // The grid itself now starts at startHour (nothing above it to scroll
    // up to), so landing on business hours is just scrolling back to the
    // top — re-run whenever the visible days change (prev/next/today
    // nav), not just on first mount, so jumping weeks doesn't leave the
    // scroll position wherever the admin happened to leave it on the
    // evening hours below.
    scrollRef.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]?.getTime()]);

  function startDrag(
    e: React.PointerEvent,
    occurrence: CalendarOccurrence,
    mode: "move" | "resize",
  ) {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const blockRect = (
      e.currentTarget as HTMLElement
    ).closest("button")!.getBoundingClientRect();
    setDrag({
      occurrence,
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originalStart: occurrence.occurrenceStart,
      originalEnd: occurrence.occurrenceEnd,
      moved: false,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      blockRect,
      previewStart: occurrence.occurrenceStart,
      previewEnd: occurrence.occurrenceEnd,
    });
  }

  function dropTargetFromPointer(clientX: number, clientY: number) {
    for (let i = 0; i < dayColumnRefs.current.length; i++) {
      const rect = dayColumnRefs.current[i]?.getBoundingClientRect();
      if (rect && clientX >= rect.left && clientX < rect.right) {
        // The column's own top edge is startHour now, not midnight — fold
        // that back in before snapping/clamping so the result stays real
        // minutes-since-midnight, same as everywhere else here.
        const offsetY = clientY - rect.top;
        const snapped = snapMinutes(
          (offsetY / HOUR_HEIGHT) * 60 + startHour * 60,
        );
        const clamped = Math.max(
          startHour * 60,
          Math.min(24 * 60 - MIN_DURATION_MINUTES, snapped),
        );
        return { dayIndex: i, minutesFromMidnight: clamped };
      }
    }
    return null;
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

    if (drag.mode === "resize") {
      const deltaMinutes = snapMinutes((dy / HOUR_HEIGHT) * 60);
      const minEnd = new Date(
        drag.originalStart.getTime() + MIN_DURATION_MINUTES * 60000,
      );
      const newEnd = new Date(drag.originalEnd.getTime() + deltaMinutes * 60000);
      setDrag({
        ...drag,
        moved: true,
        currentClientX: e.clientX,
        currentClientY: e.clientY,
        previewStart: drag.originalStart,
        previewEnd: newEnd < minEnd ? minEnd : newEnd,
      });
      return;
    }

    const target = dropTargetFromPointer(e.clientX, e.clientY);
    if (!target) {
      setDrag({ ...drag, moved: true, currentClientX: e.clientX, currentClientY: e.clientY });
      return;
    }
    const dayDate = days[target.dayIndex];
    const newStart = new Date(
      dayDate.getFullYear(),
      dayDate.getMonth(),
      dayDate.getDate(),
      0,
      target.minutesFromMidnight,
    );
    const duration = drag.originalEnd.getTime() - drag.originalStart.getTime();
    setDrag({
      ...drag,
      moved: true,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      previewStart: newStart,
      previewEnd: new Date(newStart.getTime() + duration),
    });
  }

  function handlePointerUp(e: React.PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.moved) {
      justDraggedRef.current = true;
      // Self-clears shortly after in case the synthetic click that normally
      // resets it (handleBlockClick) never arrives for some reason — never
      // leaves every future click on this grid permanently swallowed.
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 300);
      onReschedule(drag.occurrence, drag.previewStart, drag.previewEnd);
    }
    setDrag(null);
  }

  function handleBlockClick(occurrence: CalendarOccurrence) {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    onEventClick(occurrence);
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-[10px] border border-border">
      <div className="flex border-b border-border bg-surface2">
        <div className="flex w-14 shrink-0 items-end justify-start pb-1 pl-1.5 text-[10px] text-muted">
          {gmtOffsetLabel(timeZone)}
        </div>
        {days.map((day) => (
          <div
            key={day.toISOString()}
            className="font-condensed flex-1 border-l border-border py-2 text-center"
          >
            <p className="text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
              {day.toLocaleDateString("en-US", { weekday: "short" })}
            </p>
            <p
              className={`mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-bold ${
                isSameDay(day, today)
                  ? "bg-[var(--copper-metal)] text-white"
                  : "text-foreground"
              }`}
            >
              {day.getDate()}
            </p>
          </div>
        ))}
      </div>

      {occurrences.some((occ) => occ.allDay) && (
        <div className="flex border-b border-border">
          <div className="w-14 shrink-0" />
          {days.map((day) => {
            const dayStart = startOfDay(day);
            const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
            const allDayOccurrences = occurrences.filter(
              (occ) =>
                occ.allDay &&
                occ.occurrenceStart < dayEnd &&
                occ.occurrenceEnd > dayStart,
            );
            return (
              <div
                key={day.toISOString()}
                className="flex-1 space-y-0.5 border-l border-border p-1"
              >
                {allDayOccurrences.map((occ) => (
                  <button
                    key={occ.occurrenceKey}
                    type="button"
                    onClick={() => onEventClick(occ)}
                    className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-bold text-black hover:brightness-110 ${barClass(occ.color)}`}
                    title={occ.title}
                  >
                    {occ.title}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div
        ref={scrollRef}
        className="relative overflow-y-auto"
        style={{ maxHeight: VIEWPORT_HEIGHT }}
      >
        <div
          className="relative flex"
          style={{ height: HOURS.length * HOUR_HEIGHT }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => setDrag(null)}
        >
          <div className="w-14 shrink-0">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="relative border-t border-border/60 text-right text-[10px] text-muted"
                style={{ height: HOUR_HEIGHT }}
              >
                <span className="absolute -top-2 right-1.5 bg-surface px-0.5">
                  {hour === startHour
                    ? ""
                    : new Date(2000, 0, 1, hour).toLocaleTimeString("en-US", {
                        hour: "numeric",
                      })}
                </span>
              </div>
            ))}
          </div>

          {days.map((day, dayIndex) => {
            const dayStart = startOfDay(day);
            const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
            const dayOccurrences = occurrences.filter(
              (occ) =>
                !occ.allDay &&
                occ.occurrenceStart < dayEnd &&
                occ.occurrenceEnd > dayStart &&
                // The dragged event itself is hidden from its origin slot
                // while being moved — it's shown as a floating ghost
                // instead (below) so it can visually cross into another
                // day's column. A resize has nowhere to go but stays put.
                !(drag?.mode === "move" && drag.moved && occ.occurrenceKey === drag.occurrence.occurrenceKey),
            );
            const laidOut = layoutDay(dayOccurrences);

            return (
              <div
                key={day.toISOString()}
                ref={(el) => {
                  dayColumnRefs.current[dayIndex] = el;
                }}
                className="relative flex-1 border-l border-border"
              >
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="border-t border-border/60"
                    style={{ height: HOUR_HEIGHT }}
                  />
                ))}
                {laidOut.map((laid) => (
                  <EventBlock
                    key={laid.occurrence.occurrenceKey}
                    laid={laid}
                    onClick={() => handleBlockClick(laid.occurrence)}
                    canManage={canManage(laid.occurrence)}
                    onDragStart={(e, occ) => startDrag(e, occ, "move")}
                    onResizeStart={(e, occ) => startDrag(e, occ, "resize")}
                    detailed={days.length === 1}
                    startHour={startHour}
                    resizePreviewEnd={
                      drag?.mode === "resize" &&
                      drag.moved &&
                      drag.occurrence.occurrenceKey === laid.occurrence.occurrenceKey
                        ? drag.previewEnd
                        : null
                    }
                  />
                ))}
              </div>
            );
          })}
        </div>

        {/* Floating "move" ghost — follows the pointer in real pixels while
            dragging, independent of which day column it currently reads as
            being over (that's computed separately, from the pointer
            position, for the actual reschedule). */}
        {drag?.mode === "move" && drag.moved && (
          <div
            className="pointer-events-none fixed z-20 overflow-hidden rounded-md text-left text-[11px] leading-tight opacity-90 shadow-lg"
            style={{
              left: drag.blockRect.left + (drag.currentClientX - drag.startClientX),
              top: drag.blockRect.top + (drag.currentClientY - drag.startClientY),
              width: drag.blockRect.width,
              height: drag.blockRect.height,
            }}
          >
            {/* Same inline-style-not-utility-classes fix as the real event
                button above — see its comment. */}
            <div style={{ position: "absolute", inset: 0 }} className={barClass(drag.occurrence.color)} />
            <div className="relative px-1.5 py-0.5 text-black">
              <span className="block truncate font-bold">{drag.occurrence.title}</span>
              <span className="block truncate text-black/70">
                {formatEventRange(drag.previewStart, drag.previewEnd)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
