import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { createEvent, deleteEvent } from "@/lib/crm-actions";
import { localDateKey, localParts, zonedTime } from "@/lib/time";
import { timeOnly } from "@/lib/format";
import { Card, Field, Input, PageHeader, Select, Textarea, buttonClass } from "@/components/ui";
import { TzOffset } from "@/components/TzOffset";

type Item = { id: string; kind: "event" | "task" | "booked"; title: string; at: string; contactId: string | null };

function todayKey(tz: string) {
  return localDateKey(new Date(), tz);
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const sp = await searchParams;
  const tz = org.timezone;
  const now = localParts(new Date(), tz);
  const [y, m] = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m!.split("-").map(Number) : [now.year, now.month];

  const monthStart = zonedTime(y, m, 1, 0, 0, tz);
  const monthEnd = zonedTime(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1, 0, 0, tz);
  const [{ data: events }, { data: tasks }] = await Promise.all([
    supabase.from("calendar_events").select("id, title, starts_at, contact_id").eq("agent_id", agent.id).gte("starts_at", monthStart.toISOString()).lt("starts_at", monthEnd.toISOString()).order("starts_at"),
    supabase.from("tasks").select("id, title, due_at, contact_id, done_at").eq("agent_id", agent.id).gte("due_at", monthStart.toISOString()).lt("due_at", monthEnd.toISOString()).order("due_at"),
  ]);
  const items: Item[] = [
    ...(events ?? []).map((e) => ({ id: e.id as string, kind: "event" as const, title: e.title as string, at: e.starts_at as string, contactId: e.contact_id as string | null })),
    ...(tasks ?? []).filter((t) => !t.done_at).map((t) => ({ id: t.id as string, kind: "task" as const, title: t.title as string, at: t.due_at as string, contactId: t.contact_id as string | null })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const byDay = new Map<string, Item[]>();
  for (const it of items) {
    const k = localDateKey(new Date(it.at), tz);
    byDay.set(k, [...(byDay.get(k) ?? []), it]);
  }

  // Month grid starting on Sunday.
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${y}-${String(m).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const today = todayKey(tz);
  const selected = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const monthKey = `${y}-${String(m).padStart(2, "0")}`;
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const back = `/calendar?m=${monthKey}&d=${selected}`;
  const { data: contacts } = await supabase.from("contacts").select("id, business_name, owner_name").eq("agent_id", agent.id).not("sentiment_tag", "eq", "new").order("updated_at", { ascending: false }).limit(200);

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle={`Appointments and task due dates · ${tz}`}
        actions={
          <div className="flex items-center gap-2 text-sm">
            <Link href={`/calendar?m=${shift(-1)}`} className={buttonClass("ghost", "sm")}>←</Link>
            <span className="w-36 text-center font-medium text-brand">{label}</span>
            <Link href={`/calendar?m=${shift(1)}`} className={buttonClass("ghost", "sm")}>→</Link>
            <Link href="/calendar" className={buttonClass("ghost", "sm")}>Today</Link>
          </div>
        }
      />
      <div className="grid gap-5 xl:grid-cols-4">
        <div className="overflow-hidden rounded-xl border border-line bg-white xl:col-span-3">
          <div className="grid grid-cols-7 bg-canvas text-center text-xs font-semibold uppercase tracking-wide text-muted">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((k, i) => {
              const list = k ? byDay.get(k) ?? [] : [];
              return (
                <Link
                  key={i}
                  href={k ? `/calendar?m=${monthKey}&d=${k}` : "#"}
                  className={clsx("min-h-28 border-r border-t border-line p-1.5 text-left", !k && "pointer-events-none bg-canvas/50", k === selected && "bg-mint-50")}
                >
                  {k ? (
                    <>
                      <div className={clsx("mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs", k === today ? "bg-brand font-semibold text-white" : "text-muted")}>
                        {Number(k.slice(8))}
                      </div>
                      <div className="space-y-0.5">
                        {list.slice(0, 3).map((it) => (
                          <div key={it.id} className={clsx("truncate rounded px-1 text-[11px]", it.kind === "event" ? "bg-brand text-white" : "bg-mint-100 text-brand-900")}>
                            {timeOnly(it.at, tz)} {it.title}
                          </div>
                        ))}
                        {list.length > 3 ? <div className="text-[11px] text-muted">+{list.length - 3} more</div> : null}
                      </div>
                    </>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="space-y-5">
          <Card title={new Date(`${selected}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}>
            <ul className="space-y-2 text-sm">
              {(byDay.get(selected) ?? []).map((it) => (
                <li key={it.id} className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-brand">{timeOnly(it.at, tz)} · {it.title}</div>
                    <div className="text-xs text-muted">
                      {it.kind === "event" ? "Appointment" : "Task"}
                      {it.contactId ? <> · <Link href={`/contacts/${it.contactId}`} className="text-brand-600 hover:underline">Contact</Link></> : null}
                    </div>
                  </div>
                  {it.kind === "event" ? (
                    <form action={deleteEvent}>
                      <input type="hidden" name="event_id" value={it.id} />
                      <input type="hidden" name="back" value={back} />
                      <button className="text-xs text-red-700 hover:underline">Delete</button>
                    </form>
                  ) : null}
                </li>
              ))}
              {!(byDay.get(selected) ?? []).length ? <li className="text-muted">Nothing scheduled.</li> : null}
            </ul>
          </Card>
          <Card title="New appointment">
            <form action={createEvent} className="space-y-3">
              <TzOffset />
              <input type="hidden" name="back" value={back} />
              <Field label="Title"><Input name="title" required placeholder="Call with merchant" /></Field>
              <Field label="Starts"><Input name="starts_at" type="datetime-local" required defaultValue={`${selected}T10:00`} /></Field>
              <Field label="Length">
                <Select name="duration_min" defaultValue="30">
                  {[15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} min</option>)}
                </Select>
              </Field>
              <Field label="Contact (optional)">
                <Select name="contact_id" defaultValue="">
                  <option value="">—</option>
                  {(contacts ?? []).map((c) => <option key={c.id} value={c.id}>{c.business_name || c.owner_name}</option>)}
                </Select>
              </Field>
              <Field label="Notes"><Textarea name="notes" rows={2} /></Field>
              <button className={buttonClass("primary")}>Add to calendar</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
