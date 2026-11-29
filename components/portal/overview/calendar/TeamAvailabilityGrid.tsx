"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { startOfDay } from "@/lib/calendarRecurrence";

const HOUR_HEIGHT = 40; // px — a bit more compact than the main TimeGrid's, since this is one day's worth of columns across potentially many agents
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const VISIBLE_START_HOUR = 7;
const VISIBLE_HOURS = 13;
const VIEWPORT_HEIGHT = VISIBLE_HOURS * HOUR_HEIGHT;

type AgentBusy = { id: string; name: string | null; busy: { start: string; end: string }[] };

function minutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** Who's free, who's busy, for a given day — every active agent (or a
 *  manager's own downline) as a column, their busy blocks as plain colored
 *  bars with no title or other detail, so an admin/manager can see who has
 *  an opening without it doubling as a window into anyone's personal
 *  calendar content. Admin-only entry point (see CalendarWidget's view
 *  switcher) — this is a separate, simpler day-only grid rather than a
 *  4th mode bolted onto MonthGrid/TimeGrid, since its columns are people,
 *  not dates. */
export function TeamAvailabilityGrid() {
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [agents, setAgents] = useState<AgentBusy[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function load() {
      const start = day;
      const end = new Date(day.getTime() + 24 * 60 * 60 * 1000);
      setAgents(null);
      setError(null);
      fetch(`/api/admin/calendar-events/busy?start=${start.toISOString()}&end=${end.toISOString()}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((data) => setAgents(data.agents))
        .catch(() => setError("Failed to load team availability."));
    }
    load();
  }, [day]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: VISIBLE_START_HOUR * HOUR_HEIGHT });
  }, [agents]);

  const dayLabel = useMemo(
    () => day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
    [day],
  );

  return (
    <div>
      <div className="mb-3 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setDay((d) => new Date(d.getTime() - 24 * 60 * 60 * 1000))}
          aria-label="Previous day"
          className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-condensed min-w-[200px] text-center text-[13px] font-bold tracking-wide text-foreground uppercase">
          {dayLabel}
        </p>
        <button
          type="button"
          onClick={() => setDay((d) => new Date(d.getTime() + 24 * 60 * 60 * 1000))}
          aria-label="Next day"
          className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-light">{error}</p>
      ) : !agents ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : agents.length === 0 ? (
        <p className="text-sm text-muted">No agents in view.</p>
      ) : (
        <div className="flex flex-col overflow-hidden rounded-[10px] border border-border">
          <div className="flex border-b border-border bg-surface2">
            <div className="w-14 shrink-0" />
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="font-condensed flex-1 truncate border-l border-border px-1 py-2 text-center text-[11px] font-bold tracking-[0.05em] text-muted uppercase"
                title={agent.name ?? ""}
              >
                {agent.name ?? "—"}
              </div>
            ))}
          </div>
          <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight: VIEWPORT_HEIGHT }}>
            <div className="relative flex" style={{ height: HOURS.length * HOUR_HEIGHT }}>
              <div className="w-14 shrink-0">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="relative border-t border-border/60 text-right text-[10px] text-muted"
                    style={{ height: HOUR_HEIGHT }}
                  >
                    <span className="absolute -top-2 right-1.5 bg-surface px-0.5">
                      {hour === 0
                        ? ""
                        : new Date(2000, 0, 1, hour).toLocaleTimeString("en-US", { hour: "numeric" })}
                    </span>
                  </div>
                ))}
              </div>
              {agents.map((agent) => (
                <div key={agent.id} className="relative flex-1 border-l border-border">
                  {HOURS.map((hour) => (
                    <div key={hour} className="border-t border-border/60" style={{ height: HOUR_HEIGHT }} />
                  ))}
                  {agent.busy.map((block, i) => {
                    const start = new Date(block.start);
                    const end = new Date(block.end);
                    const top = (minutesSinceMidnight(start) / 60) * HOUR_HEIGHT;
                    const height = Math.max(
                      6,
                      ((end.getTime() - start.getTime()) / 60000 / 60) * HOUR_HEIGHT,
                    );
                    return (
                      <div
                        key={i}
                        className="absolute inset-x-0.5 rounded bg-red-light/70"
                        style={{ top, height }}
                        title={`Busy ${start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}–${end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
