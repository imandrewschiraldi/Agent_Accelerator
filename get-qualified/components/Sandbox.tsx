"use client";

import { useState } from "react";
import clsx from "clsx";
import { Button, Input } from "@/components/ui";

interface Line {
  from: "us" | "them";
  text: string;
  note?: string;
}

/** Test chat for the AI Agent Studio. Uses the unsaved form values; sends no real texts. */
export function Sandbox({ formId }: { formId: string }) {
  const [lines, setLines] = useState<Line[]>([
    { from: "us", text: "Hi Maria, it's Alex with Summit Funding. Are you open to working capital for Sunrise Auto Repair this month?" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!input.trim()) return;
    const form = document.getElementById(formId) as HTMLFormElement | null;
    const fd = form ? new FormData(form) : new FormData();
    const history = [...lines, { from: "them" as const, text: input.trim() }];
    setLines(history);
    setInput("");
    setBusy(true);
    const res = await fetch("/api/ai/sandbox", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ai_system_prompt: fd.get("ai_system_prompt"),
        ai_qualifying_rules: fd.get("ai_qualifying_rules"),
        booking_link: fd.get("booking_link"),
        history: history.map(({ from, text }) => ({ from, text })),
      }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setLines((l) => [...l, { from: "us", text: "", note: json.error ?? "Error" }]);
    setLines((l) => [
      ...l,
      json.hand_off
        ? { from: "us", text: "", note: `Hands off to you: ${json.hand_off_reason}` }
        : { from: "us", text: json.reply },
    ]);
  }

  return (
    <div className="flex h-[520px] flex-col rounded-xl border border-line bg-white">
      <div className="border-b border-line px-4 py-2.5 text-sm font-semibold text-brand">
        Test chat <span className="font-normal text-muted">(pretend lead: Maria, Sunrise Auto Repair, FL)</span>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto bg-canvas p-4">
        {lines.map((l, i) =>
          l.note ? (
            <p key={i} className="text-center text-xs text-amber-800">
              {l.note}
            </p>
          ) : (
            <div key={i} className={clsx("flex", l.from === "us" ? "justify-end" : "justify-start")}>
              <p className={clsx("max-w-[80%] rounded-2xl px-3 py-2 text-sm", l.from === "us" ? "bg-brand text-white" : "border border-line bg-white")}>
                {l.text}
              </p>
            </div>
          ),
        )}
        {busy ? <p className="text-xs text-muted">AI is typing…</p> : null}
      </div>
      <div className="flex gap-2 border-t border-line p-3">
        <Input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Reply as the prospect…" />
        <Button onClick={send} disabled={busy}>
          Send
        </Button>
        <Button variant="ghost" onClick={() => setLines(lines.slice(0, 1))}>
          Reset
        </Button>
      </div>
    </div>
  );
}
