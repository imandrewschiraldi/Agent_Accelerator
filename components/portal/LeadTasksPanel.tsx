"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { formatDob } from "@/lib/formatDob";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListTodo } from "lucide-react";

type LeadTaskRow = {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  completed: boolean;
};

/** One Lead's own open/completed tasks — callbacks, follow-ups, reminders
 *  tied to this specific contact, same data the Contacts page's own cross-
 *  lead "Tasks" tab already lists (components/agent/contacts/TasksPanel.tsx)
 *  but scoped here to one record, the way GoHighLevel surfaces an
 *  Opportunity's own tasks right on its detail view instead of only in a
 *  separate global tasks list. Reused on a Policy's edit modal too (passed
 *  that Policy's own originating leadId) since the task model is Lead-
 *  scoped — same "same person, same journey" reasoning as ActivityTimeline. */
export function LeadTasksPanel({ leadId }: { leadId: string }) {
  const [tasks, setTasks] = useState<LeadTaskRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  // Bumped after add/toggle to force the list effect below to refetch —
  // simpler than threading a second "reload" path through it.
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    function readClock() {
      setNow(Date.now());
    }
    readClock();
  }, []);

  useEffect(() => {
    function load() {
      setError(null);
      fetch(`/api/agent/lead-tasks?leadId=${leadId}&includeCompleted=${includeCompleted}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((data) => setTasks(data.tasks ?? []))
        .catch(() => setError("Failed to load tasks."));
    }
    load();
  }, [leadId, includeCompleted, refreshKey]);

  async function addTask() {
    if (!title.trim()) return;
    setSaving(true);
    setAddError(null);
    const res = await fetch("/api/agent/lead-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId, title: title.trim(), dueAt: dueAt || null }),
    });
    setSaving(false);
    if (res.ok) {
      setTitle("");
      setDueAt("");
      setRefreshKey((k) => k + 1);
    } else {
      const data = await res.json().catch(() => null);
      setAddError(data?.error ?? "Failed to add task.");
    }
  }

  async function toggleCompleted(task: LeadTaskRow) {
    setTasks(
      (prev) =>
        prev?.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t)) ?? prev,
    );
    await fetch(`/api/agent/lead-tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: !task.completed }),
    });
    if (!includeCompleted) setRefreshKey((k) => k + 1);
  }

  async function deleteTask(task: LeadTaskRow) {
    setTasks((prev) => prev?.filter((t) => t.id !== task.id) ?? prev);
    await fetch(`/api/agent/lead-tasks/${task.id}`, { method: "DELETE" });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tasks</CardTitle>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input
            type="checkbox"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
          />
          Show completed
        </label>
      </CardHeader>

      <div className="mb-3 flex gap-2">
        <Input
          placeholder="New task..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
        />
        <input
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          className="w-36 rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground focus:outline-none"
        />
        <Button onClick={addTask} disabled={saving || !title.trim()}>
          Add
        </Button>
      </div>
      {addError && <p className="mb-3 text-sm text-red-light">{addError}</p>}

      {error ? (
        <p className="text-sm text-red-light">{error}</p>
      ) : !tasks ? (
        <Skeleton rows={3} />
      ) : tasks.length === 0 ? (
        <EmptyState icon={ListTodo} message="No tasks yet." />
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => {
            const overdue =
              !task.completed && !!task.dueAt && now !== null && new Date(task.dueAt).getTime() < now;
            return (
              <div
                key={task.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface2 px-3 py-2"
              >
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => toggleCompleted(task)}
                />
                <p
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm text-foreground",
                    task.completed && "text-muted line-through",
                  )}
                >
                  {task.title}
                </p>
                {task.dueAt && (
                  <span
                    className={cn(
                      "font-condensed shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase",
                      overdue ? "bg-red-light/20 text-red-light" : "bg-amber/20 text-amber",
                    )}
                  >
                    {overdue ? "Overdue" : "Due"} {formatDob(task.dueAt)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => deleteTask(task)}
                  aria-label="Delete task"
                  className="shrink-0 text-muted transition-colors hover:text-red-light"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
