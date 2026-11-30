"use client";

import { useEffect, useState } from "react";
import { Select, Input } from "@/components/ui/Input";

export type CalendarOption = { id: string; name: string };

/** Which named Calendar an AGENCY event is filed under — "Agency" (the
 *  built-in default, value "") plus every admin-created Calendar, with an
 *  inline "+ Create new calendar…" that adds one without leaving the form,
 *  same pattern OptionSelect already uses for Lead Type/Source on the
 *  Contacts page. Admin-only, same as the rest of the agency event form. */
export function CalendarSelect({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (calendarId: string | null) => void;
}) {
  const [calendars, setCalendars] = useState<CalendarOption[]>([]);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    fetch("/api/portal/calendars")
      .then((res) => res.json())
      .then((data) => setCalendars(data.calendars ?? []))
      .catch(() => {});
  }, []);

  async function createCalendar() {
    const name = newName.trim();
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
      onChange(data.calendar.id);
    }
    setAdding(false);
    setNewName("");
  }

  if (adding) {
    return (
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              createCalendar();
            }
            if (e.key === "Escape") setAdding(false);
          }}
          placeholder="New calendar name"
          className="flex-1"
        />
        <button
          type="button"
          onClick={createCalendar}
          className="font-condensed shrink-0 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
        >
          Add
        </button>
        <button
          type="button"
          onClick={() => setAdding(false)}
          className="font-condensed shrink-0 text-[11px] font-bold tracking-wide text-muted uppercase hover:underline"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <Select
      value={value ?? ""}
      onChange={(e) => {
        if (e.target.value === "__new__") {
          setAdding(true);
          return;
        }
        onChange(e.target.value || null);
      }}
    >
      <option value="">Agency</option>
      {calendars.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
      <option value="__new__">+ Create new calendar…</option>
    </Select>
  );
}
