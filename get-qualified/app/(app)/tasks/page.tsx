import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { completeTask } from "@/lib/crm-actions";
import { dateTime, rangeStart } from "@/lib/format";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { TaskForm } from "@/components/TaskForm";

type TaskRow = { id: string; title: string; due_at: string; done_at: string | null; contact_id: string | null; contacts: { business_name?: string; owner_name?: string } | { business_name?: string; owner_name?: string }[] | null };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const { done } = await searchParams;
  const tz = org.timezone;
  const base = supabase
    .from("tasks")
    .select("id, title, due_at, done_at, contact_id, contacts(business_name, owner_name)")
    .eq("agent_id", agent.id);
  const { data } = await (done ? base.not("done_at", "is", null).order("done_at", { ascending: false }).limit(200) : base.is("done_at", null).order("due_at").limit(500));
  const tasks = (data ?? []) as TaskRow[];

  const startToday = rangeStart("today", tz)!.getTime();
  const startTomorrow = startToday + 86_400_000;
  const groups = done
    ? [{ key: "Completed", items: tasks }]
    : [
        { key: "Overdue", items: tasks.filter((t) => new Date(t.due_at).getTime() < startToday) },
        { key: "Today", items: tasks.filter((t) => { const x = new Date(t.due_at).getTime(); return x >= startToday && x < startTomorrow; }) },
        { key: "Upcoming", items: tasks.filter((t) => new Date(t.due_at).getTime() >= startTomorrow) },
      ];

  return (
    <>
      <PageHeader
        title="My Tasks"
        subtitle="Callbacks and follow-ups. You get a desktop reminder when one comes due."
        actions={
          <div className="flex rounded-lg border border-line bg-white p-0.5 text-sm">
            <Link href="/tasks" className={clsx("rounded-md px-3 py-1", !done ? "bg-brand text-white" : "text-muted")}>Open</Link>
            <Link href="/tasks?done=1" className={clsx("rounded-md px-3 py-1", done ? "bg-brand text-white" : "text-muted")}>Completed</Link>
          </div>
        }
      />
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {groups.map((g) => (
            <Card key={g.key} title={<span className={g.key === "Overdue" && g.items.length ? "text-red-700" : ""}>{g.key} <span className="text-sm font-normal text-muted">({g.items.length})</span></span>}>
              <ul className="divide-y divide-line">
                {g.items.map((t) => {
                  const c = Array.isArray(t.contacts) ? t.contacts[0] : t.contacts;
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <div className={clsx("font-medium", t.done_at ? "text-muted line-through" : "text-brand")}>{t.title}</div>
                        {t.contact_id ? <Link href={`/contacts/${t.contact_id}`} className="text-xs text-brand-600 hover:underline">{c?.business_name || c?.owner_name || "Contact"}</Link> : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-3 text-xs text-muted">
                        {dateTime(t.due_at, tz)}
                        <form action={completeTask}>
                          <input type="hidden" name="task_id" value={t.id} />
                          <input type="hidden" name="back" value={done ? "/tasks?done=1" : "/tasks"} />
                          {t.done_at ? <input type="hidden" name="undo" value="1" /> : null}
                          <button className={buttonClass(t.done_at ? "ghost" : "accent", "sm")}>{t.done_at ? "Reopen" : "Done"}</button>
                        </form>
                      </div>
                    </li>
                  );
                })}
                {!g.items.length ? <li className="py-2 text-sm text-muted">Nothing here.</li> : null}
              </ul>
            </Card>
          ))}
        </div>
        <Card title="New task">
          <TaskForm back="/tasks" />
        </Card>
      </div>
    </>
  );
}
