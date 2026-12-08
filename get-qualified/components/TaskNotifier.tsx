"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface DueTask {
  id: string;
  title: string;
  due_at: string;
  contact_id: string | null;
}

/** Polls for tasks coming due; shows a toast and (if allowed) a browser notification. */
export function TaskNotifier() {
  const [toasts, setToasts] = useState<DueTask[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    const init = setTimeout(() => setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission), 0);
    async function poll() {
      const res = await fetch("/api/tasks/due", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const { due } = (await res.json()) as { due: DueTask[] };
      if (!due.length) return;
      setToasts((t) => [...t, ...due]);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const task of due) new Notification("Task due", { body: task.title, tag: task.id });
      }
    }
    const first = setTimeout(poll, 3000);
    const id = setInterval(poll, 60_000);
    return () => {
      clearTimeout(init);
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 space-y-2">
      {permission === "default" ? (
        <button
          onClick={async () => setPermission(await Notification.requestPermission())}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-left text-xs text-muted shadow-sm hover:text-brand"
        >
          🔔 Turn on desktop reminders for tasks and callbacks
        </button>
      ) : null}
      {toasts.map((t) => (
        <div key={t.id} className="rounded-lg border border-mint bg-white p-3 text-sm shadow-lg">
          <div className="text-xs font-semibold uppercase tracking-wide text-mint-600">Task due</div>
          <div className="font-medium text-brand">{t.title}</div>
          <div className="mt-1 flex gap-3 text-xs">
            {t.contact_id ? (
              <Link href={`/contacts/${t.contact_id}`} className="text-brand-600 underline">
                Open contact
              </Link>
            ) : null}
            <Link href="/tasks" className="text-brand-600 underline">
              My Tasks
            </Link>
            <button className="ml-auto text-muted" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
