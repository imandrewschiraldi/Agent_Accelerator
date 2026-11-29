"use client";

import { useRef, useState } from "react";
import {
  addDays,
  formatTime,
  isSameDay,
  monthGridRange,
  MONTH_GRID_WEEKS,
  type CalendarOccurrence,
} from "@/lib/calendarRecurrence";
import { PIPELINE_STAGE_COLOR_CLASSES } from "@/lib/pipelineStageColors";

function dotClass(color: string): string {
  return (
    PIPELINE_STAGE_COLOR_CLASSES[
      color as keyof typeof PIPELINE_STAGE_COLOR_CLASSES
    ]?.dot ?? PIPELINE_STAGE_COLOR_CLASSES.copper.dot
  );
}

const WEEKDAY_LABELS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
// However many events actually fit on a line or two before the cell would
// need to grow — past this, the rest collapse into "N more" instead of
// shrinking every cell to fit its busiest day, same as Google Calendar's
// own month view.
const MAX_VISIBLE_PER_DAY = 2;
// Same click-vs-drag threshold TimeGrid uses.
const DRAG_THRESHOLD_PX = 4;

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** Groups already-expanded occurrences by calendar day, for O(1) lookup per
 *  cell instead of filtering the whole list once per grid cell. */
export function groupOccurrencesByDay(
  occurrences: CalendarOccurrence[],
): Map<string, CalendarOccurrence[]> {
  const map = new Map<string, CalendarOccurrence[]>();
  for (const occ of occurrences) {
    const key = dateKey(occ.occurrenceStart);
    const existing = map.get(key);
    if (existing) existing.push(occ);
    else map.set(key, [occ]);
  }
  return map;
}

type DragState = {
  occurrence: CalendarOccurrence;
  startClientX: number;
  startClientY: number;
  moved: boolean;
  hoverDayKey: string | null;
};

export function MonthGrid({
  monthAnchor,
  occurrences,
  onDayClick,
  onEventClick,
  today,
  canManage,
  onReschedule,
}: {
  monthAnchor: Date;
  occurrences: CalendarOccurrence[];
  onDayClick: (date: Date) => void;
  onEventClick: (occurrence: CalendarOccurrence) => void;
  // Passed down from CalendarWidget (already shifted into the viewer's
  // chosen zone, see lib/timeZoneMath.ts) rather than computed locally as
  // `new Date()` — this and `monthAnchor`/`occurrences` need to agree on
  // which zone they're all reading "today" in, or the wrong cell gets the
  // "today" highlight.
  today: Date;
  // Whether the viewer can drag a given occurrence to another day at all
  // (an admin managing an agency event, or anyone managing their own
  // personal one).
  canManage: (occurrence: CalendarOccurrence) => boolean;
  // Month view only ever changes which day an event falls on — the time of
  // day and duration carry over unchanged (resizing needs an hour grid,
  // which this view doesn't have; see TimeGrid for that). Dates are in this
  // component's own "shifted" display space, same as everywhere else here.
  onReschedule: (occurrence: CalendarOccurrence, newStart: Date, newEnd: Date) => void;
}) {
  const { start } = monthGridRange(monthAnchor);
  const days = Array.from({ length: MONTH_GRID_WEEKS * 7 }, (_, i) =>
    addDays(start, i),
  );
  const byDay = groupOccurrencesByDay(occurrences);
  const monthIndex = monthAnchor.getMonth();

  const dayCellRefs = useRef(new Map<string, HTMLDivElement>());
  const [drag, setDrag] = useState<DragState | null>(null);
  const justDraggedRef = useRef(false);

  function dayKeyFromPointer(clientX: number, clientY: number): string | null {
    for (const [key, el] of dayCellRefs.current) {
      const rect = el.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX < rect.right &&
        clientY >= rect.top &&
        clientY < rect.bottom
      ) {
        return key;
      }
    }
    return null;
  }

  function handlePointerDown(e: React.PointerEvent, occurrence: CalendarOccurrence) {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({
      occurrence,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      hoverDayKey: null,
    });
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    setDrag({
      ...drag,
      moved: true,
      hoverDayKey: dayKeyFromPointer(e.clientX, e.clientY),
    });
  }

  function handlePointerUp() {
    if (!drag) return;
    if (drag.moved && drag.hoverDayKey) {
      const targetDay = days.find((d) => dateKey(d) === drag.hoverDayKey);
      const originalDay = drag.occurrence.occurrenceStart;
      if (targetDay && dateKey(targetDay) !== dateKey(originalDay)) {
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 300);
        const newStart = new Date(
          targetDay.getFullYear(),
          targetDay.getMonth(),
          targetDay.getDate(),
          originalDay.getHours(),
          originalDay.getMinutes(),
        );
        const duration =
          drag.occurrence.occurrenceEnd.getTime() - originalDay.getTime();
        onReschedule(drag.occurrence, newStart, new Date(newStart.getTime() + duration));
      }
    }
    setDrag(null);
  }

  function handleEventClick(occ: CalendarOccurrence) {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    onEventClick(occ);
  }

  return (
    <div
      className="grid grid-cols-7 overflow-hidden rounded-[10px] border-t border-l border-border"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      {WEEKDAY_LABELS.map((label) => (
        <div
          key={label}
          className="font-condensed border-r border-b border-border bg-surface2 py-2 text-center text-[11px] font-bold tracking-[0.1em] text-muted uppercase"
        >
          {label}
        </div>
      ))}
      {days.map((day) => {
        const key = dateKey(day);
        const dayOccurrences = byDay.get(key) ?? [];
        const visible = dayOccurrences.slice(0, MAX_VISIBLE_PER_DAY);
        const moreCount = dayOccurrences.length - visible.length;
        const inCurrentMonth = day.getMonth() === monthIndex;
        const isToday = isSameDay(day, today);
        const isDropTarget = drag?.moved && drag.hoverDayKey === key;

        return (
          <div
            key={day.toISOString()}
            ref={(el) => {
              if (el) dayCellRefs.current.set(key, el);
              else dayCellRefs.current.delete(key);
            }}
            className={`flex min-h-[92px] flex-col gap-1 border-r border-b border-border p-1.5 transition-colors ${isDropTarget ? "bg-surface2" : ""}`}
          >
            <button
              type="button"
              onClick={() => onDayClick(day)}
              className={`font-condensed self-start rounded-full px-1.5 text-[13px] font-bold transition-colors ${
                isToday
                  ? "bg-[var(--copper-metal)] text-white"
                  : inCurrentMonth
                    ? "text-foreground hover:text-white"
                    : "text-muted/50 hover:text-muted"
              }`}
            >
              {day.getDate() === 1
                ? day.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })
                : day.getDate()}
            </button>

            <div className="flex min-w-0 flex-col gap-0.5">
              {visible.map((occ) => (
                <button
                  key={occ.occurrenceKey}
                  type="button"
                  onClick={() => handleEventClick(occ)}
                  onPointerDown={
                    canManage(occ) ? (e) => handlePointerDown(e, occ) : undefined
                  }
                  className={`flex min-w-0 items-center gap-1 text-left text-[11px] text-foreground hover:text-white ${canManage(occ) ? "cursor-grab active:cursor-grabbing" : ""}`}
                  title={occ.title}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass(occ.color)}`}
                  />
                  {!occ.allDay && (
                    <span className="shrink-0 text-muted">
                      {formatTime(occ.occurrenceStart)}
                    </span>
                  )}
                  <span className="truncate">{occ.title}</span>
                </button>
              ))}
              {moreCount > 0 && (
                <button
                  type="button"
                  onClick={() => onDayClick(day)}
                  className="text-left text-[11px] text-muted hover:text-foreground"
                >
                  {moreCount} more
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
