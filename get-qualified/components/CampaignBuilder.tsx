"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { saveCampaign, type CampaignPayload } from "@/lib/campaign-actions";
import { Field, Input, Select, Textarea, buttonClass } from "@/components/ui";

type Step = CampaignPayload["first"];
type FollowUp = CampaignPayload["followups"][number];

export interface SampleLead {
  owner_name: string;
  business_name: string;
  state: string | null;
  extra: Record<string, string>;
}

const VARS: { key: string; label: string }[] = [
  { key: "owner_first_name", label: "first name" },
  { key: "owner_name", label: "full name" },
  { key: "business_name", label: "business" },
  { key: "state", label: "state" },
  { key: "agent_first_name", label: "your first name" },
  { key: "agent_name", label: "your name" },
  { key: "company", label: "company" },
  { key: "booking_link", label: "booking link" },
];

const TEMPLATES: { name: string; first: string; followups: string[] }[] = [
  {
    name: "Working capital, short and friendly",
    first: "Hi {{owner_first_name}}, it's {{agent_first_name}} with {{company}}. Is {{business_name}} open to working capital this month? Decisions in 24 hours.",
    followups: [
      "{{owner_first_name}}, quick follow-up: we can usually show options without a hard credit pull. Worth a look for {{business_name}}?",
      "Last check-in, {{owner_first_name}}. If now isn't a good time, should I circle back next month?",
    ],
  },
  {
    name: "Equipment and expansion",
    first: "Hi {{owner_first_name}}, {{agent_first_name}} here. Are you planning any equipment, inventory or expansion for {{business_name}} this quarter? We fund businesses like yours fast.",
    followups: [
      "Hi {{owner_first_name}}, just following up. Even a ballpark of what {{business_name}} needs helps me check options.",
      "{{owner_first_name}}, I'll close your file for now. Text me anytime if funding comes up.",
    ],
  },
  {
    name: "Already has an advance (consolidation)",
    first: "Hi {{owner_first_name}}, it's {{agent_first_name}}. If {{business_name}} has a daily or weekly payment on an advance, we may be able to lower it. Want me to take a look?",
    followups: [
      "{{owner_first_name}}, following up: a lot of owners we help cut their payment by consolidating. Should I run numbers for {{business_name}}?",
      "Last note, {{owner_first_name}}. Reply here whenever you'd like me to check.",
    ],
  },
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function hourLabel(h: number) {
  if (h === 0 || h === 24) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function render(template: string, lead: SampleLead, agentName: string, company: string, bookingLink: string) {
  const first = lead.owner_name.trim().split(/\s+/)[0] ?? "";
  const vars: Record<string, string> = {
    owner_first_name: first,
    owner_name: lead.owner_name,
    business_name: lead.business_name,
    state: lead.state ?? "",
    agent_name: agentName,
    agent_first_name: agentName.split(/\s+/)[0] ?? "",
    company,
    booking_link: bookingLink,
  };
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? lead.extra?.[k] ?? "").trim();
}

export function CampaignBuilder({
  initial,
  sample,
  agentName,
  company,
  bookingLink,
  sendFrom,
  sheetTitle,
  untexted,
  otherMain,
  legal,
  timeZone,
}: {
  initial: CampaignPayload;
  sample: SampleLead;
  agentName: string;
  company: string;
  bookingLink: string;
  sendFrom: string | null;
  sheetTitle: string | null;
  untexted: number;
  otherMain: string | null;
  legal: { start: number; end: number };
  timeZone: string;
}) {
  const [c, setC] = useState<CampaignPayload>(initial);
  const [startLater, setStartLater] = useState(!!initial.starts_at);
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const focused = useRef<string>("first-0");
  const extraKeys = Object.keys(sample.extra ?? {}).filter((k) => /^[a-z0-9_]+$/i.test(k)).slice(0, 12);

  const set = <K extends keyof CampaignPayload>(k: K, v: CampaignPayload[K]) => setC((cur) => ({ ...cur, [k]: v }));
  const setFirst = (patch: Partial<Step>) => setC((cur) => ({ ...cur, first: { ...cur.first, ...patch } }));
  const setFollow = (i: number, patch: Partial<FollowUp>) =>
    setC((cur) => ({ ...cur, followups: cur.followups.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));

  // Text for a box key: "first-0" (version A), "first-1".. (B, C), "follow-2".
  const getText = (key: string) => {
    const [kind, n] = key.split("-");
    const i = Number(n);
    if (kind === "first") return i === 0 ? c.first.message : c.first.variants[i - 1] ?? "";
    return c.followups[i]?.message ?? "";
  };
  const setText = (key: string, text: string) => {
    const [kind, n] = key.split("-");
    const i = Number(n);
    if (kind === "first") {
      if (i === 0) setFirst({ message: text });
      else setFirst({ variants: c.first.variants.map((v, j) => (j === i - 1 ? text : v)) });
    } else setFollow(i, { message: text });
  };
  const insert = (token: string) => {
    const key = focused.current;
    const el = refs.current[key];
    const text = getText(key);
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const next = `${text.slice(0, at)}{{${token}}}${text.slice(end)}`;
    setText(key, next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = at + token.length + 4;
      el?.setSelectionRange(pos, pos);
    });
  };

  const applyTemplate = (name: string) => {
    const t = TEMPLATES.find((x) => x.name === name);
    if (!t) return;
    setC((cur) => ({
      ...cur,
      name: cur.name || t.name,
      first: { ...cur.first, message: t.first, use_ai: false },
      followups: t.followups.map((m, i) => ({
        id: cur.followups[i]?.id ?? null,
        message: m,
        use_ai: false,
        wait_days: i === 0 ? 1 : 2,
        phone: Math.min(3, i + 2),
      })),
    }));
  };

  const box = (key: string, useAi: boolean, placeholder: string) => {
    const text = getText(key);
    return (
      <div className="space-y-2">
        <Textarea
          ref={(el) => {
            refs.current[key] = el;
          }}
          rows={4}
          value={text}
          onFocus={() => (focused.current = key)}
          onChange={(e) => setText(key, e.target.value)}
          placeholder={placeholder}
        />
        {useAi ? (
          <p className="text-xs text-muted">Claude writes each lead their own text following this, using their row from your sheet.</p>
        ) : (
          <div className="rounded-lg bg-canvas px-3 py-2 text-sm">
            <div className="mb-1 flex justify-between text-[11px] uppercase tracking-wide text-muted">
              <span>Preview</span>
              <span>{render(text, sample, agentName, company, bookingLink).length} characters</span>
            </div>
            <div className="inline-block max-w-full rounded-2xl rounded-br-sm bg-brand px-3 py-2 text-white">
              {render(text, sample, agentName, company, bookingLink) || <span className="text-white/60">Your message shows here.</span>}
            </div>
          </div>
        )}
      </div>
    );
  };

  const writeToggle = (useAi: boolean, onChange: (v: boolean) => void) => (
    <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-xs">
      {[
        [false, "Exact text"],
        [true, "AI writes it"],
      ].map(([v, label]) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => onChange(v as boolean)}
          className={clsx("rounded-md px-2.5 py-1", useAi === v ? "bg-white font-medium text-brand shadow-sm" : "text-muted")}
        >
          {label as string}
        </button>
      ))}
    </div>
  );

  const versionNames = ["A", "B", "C", "D"];
  const totalDays = c.followups.reduce((n, f) => n + f.wait_days, 0);
  const daysToClear = c.daily_cap > 0 ? Math.ceil(untexted / c.daily_cap) : null;
  const clampedStart = Math.max(c.start_hour, legal.start);

  return (
    <form action={saveCampaign} className="space-y-6">
      <input type="hidden" name="payload" value={JSON.stringify({ ...c, starts_at: startLater ? c.starts_at : null })} />

      {/* Name + leads */}
      <section className="grid gap-4 rounded-xl border border-line bg-white p-5 md:grid-cols-2">
        <Field label="Campaign name">
          <Input value={c.name} onChange={(e) => set("name", e.target.value)} placeholder="December working capital" />
        </Field>
        <div className="space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Leads</span>
          <label className="flex items-start gap-2 rounded-lg border border-line px-3 py-2.5 text-sm">
            <input type="checkbox" checked={c.main} onChange={(e) => set("main", e.target.checked)} className="mt-0.5 h-4 w-4 accent-mint" />
            <span>
              <span className="font-medium">Text new leads from {sheetTitle ? <i>{sheetTitle}</i> : "my Google Sheet"}</span>
              <span className="block text-xs text-muted">
                {untexted.toLocaleString()} lead{untexted === 1 ? "" : "s"} waiting now, plus every new row as it arrives.
                {otherMain && c.main ? ` This replaces "${otherMain}" as the campaign for new leads.` : ""}
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* First text */}
      <section className="space-y-4 rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-brand">First text</h2>
          <div className="flex items-center gap-3">
            <Select defaultValue="" onChange={(e) => applyTemplate(e.target.value)} className="w-64">
              <option value="">Start from a template…</option>
              {TEMPLATES.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </Select>
            {writeToggle(c.first.use_ai, (v) => setFirst({ use_ai: v }))}
          </div>
        </div>

        {[c.first.message, ...c.first.variants].map((_, i) => (
          <div key={i} className="space-y-1">
            {c.first.variants.length ? (
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-brand">Version {versionNames[i]}</span>
                {i > 0 ? (
                  <button type="button" className="text-red-700 hover:underline" onClick={() => setFirst({ variants: c.first.variants.filter((__, j) => j !== i - 1) })}>
                    Remove
                  </button>
                ) : null}
              </div>
            ) : null}
            {box(`first-${i}`, c.first.use_ai, c.first.use_ai ? "Introduce yourself and ask if they're open to working capital this month." : "Hi {{owner_first_name}}, it's {{agent_first_name}}…")}
          </div>
        ))}

        <div className="flex flex-wrap gap-1.5">
          {VARS.map((v) => (
            <button key={v.key} type="button" onClick={() => insert(v.key)} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-brand hover:bg-canvas">
              {v.label}
            </button>
          ))}
          {extraKeys.map((k) => (
            <button key={k} type="button" onClick={() => insert(k)} className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-xs text-muted hover:bg-canvas" title="A column from your sheet">
              {k}
            </button>
          ))}
        </div>

        {c.first.variants.length < 3 ? (
          <button type="button" className="text-sm font-medium text-brand-600 hover:underline" onClick={() => setFirst({ variants: [...c.first.variants, ""] })}>
            + A/B test {c.first.variants.length ? "another version" : "the first text"}
          </button>
        ) : null}
        {c.first.variants.length ? <p className="text-xs text-muted">Each lead gets one version at random. Reply rates per version show on the campaign.</p> : null}
      </section>

      {/* Follow-ups */}
      <section className="space-y-4 rounded-xl border border-line bg-white p-5">
        <div>
          <h2 className="text-sm font-semibold text-brand">If they never reply</h2>
          <p className="text-xs text-muted">Follow-ups stop the moment they reply from any number, opt out or book.</p>
        </div>
        {c.followups.map((f, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-line p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="text-sm font-medium text-brand">Follow-up {i + 1}</div>
              <label className="flex items-center gap-2 text-sm text-muted">
                wait
                <Select value={f.wait_days} onChange={(e) => setFollow(i, { wait_days: Number(e.target.value) })} className="w-20">
                  {Array.from({ length: 14 }, (_, d) => d + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
                business day{f.wait_days === 1 ? "" : "s"}, then text
                <Select value={f.phone} onChange={(e) => setFollow(i, { phone: Number(e.target.value) })} className="w-28">
                  {[1, 2, 3].map((p) => (
                    <option key={p} value={p}>
                      Phone {p}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="ml-auto flex items-center gap-3">
                {writeToggle(f.use_ai, (v) => setFollow(i, { use_ai: v }))}
                <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => set("followups", c.followups.filter((__, j) => j !== i))}>
                  Remove
                </button>
              </div>
            </div>
            {box(`follow-${i}`, f.use_ai, f.use_ai ? "Short follow-up from a different angle." : "{{owner_first_name}}, just following up…")}
          </div>
        ))}
        {c.followups.length < 8 ? (
          <button
            type="button"
            className="text-sm font-medium text-brand-600 hover:underline"
            onClick={() =>
              set("followups", [
                ...c.followups,
                { id: null, message: "", use_ai: c.first.use_ai, wait_days: c.followups.length ? 2 : 1, phone: Math.min(3, c.followups.length + 2) },
              ])
            }
          >
            + Add a follow-up
          </button>
        ) : null}
        <p className="text-xs text-muted">
          If a lead doesn&apos;t have the number a step asks for, the next one on their row is used.
          {c.followups.length ? ` The whole sequence runs over about ${totalDays + 1} business days.` : ""}
        </p>
      </section>

      {/* Schedule */}
      <section className="space-y-4 rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-semibold text-brand">When it sends</h2>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="From">
            <Select value={c.start_hour} onChange={(e) => set("start_hour", Number(e.target.value))} className="w-28">
              {Array.from({ length: 24 }, (_, h) => h).map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Until">
            <Select value={c.end_hour} onChange={(e) => set("end_hour", Number(e.target.value))} className="w-28">
              {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">Days</span>
            <div className="flex gap-1">
              {DAYS.map((d, i) => {
                const on = c.days.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => set("days", on ? c.days.filter((x) => x !== i) : [...c.days, i].sort())}
                    className={clsx("rounded-md border px-2.5 py-1.5 text-xs", on ? "border-brand bg-brand text-white" : "border-line text-muted hover:bg-canvas")}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <p className="text-xs text-muted">
          Each lead is texted in their own time zone: {hourLabel(clampedStart)} in California goes out at{" "}
          {hourLabel(Math.min(23, clampedStart + 3))} Eastern. Always kept within {hourLabel(legal.start)}–{hourLabel(legal.end)}, set by your admin.
          {c.end_hour <= c.start_hour ? <b className="text-red-700"> The end time has to be after the start time.</b> : null}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={startLater} onChange={(e) => setStartLater(e.target.checked)} className="h-4 w-4 accent-mint" />
            Start later
          </label>
          {startLater ? (
            <span className="flex items-center gap-2 text-sm text-muted">
              <Input type="datetime-local" value={c.starts_at ?? ""} onChange={(e) => set("starts_at", e.target.value)} className="w-56" />
              {timeZone}
            </span>
          ) : null}
        </div>
      </section>

      {/* Send from + pace */}
      <section className="grid gap-4 rounded-xl border border-line bg-white p-5 md:grid-cols-3">
        <div className="space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Send from</span>
          <div className="text-sm font-medium text-brand">{sendFrom ?? "No Sendblue number yet"}</div>
          <p className="text-xs text-muted">Your Sendblue line. Each lead always hears from the same number.</p>
        </div>
        <Field label="Texts a day (your line)" hint={daysToClear ? `About ${daysToClear} day${daysToClear === 1 ? "" : "s"} to reach the ${untexted.toLocaleString()} waiting leads.` : "0 pauses sending."}>
          <Input type="number" min={0} value={c.daily_cap} onChange={(e) => set("daily_cap", Math.max(0, Number(e.target.value) || 0))} />
        </Field>
        <div className="space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Seconds between texts</span>
          <div className="flex items-center gap-2 text-sm text-muted">
            <Input type="number" min={5} value={c.interval_min} onChange={(e) => set("interval_min", Math.max(5, Number(e.target.value) || 5))} />
            to
            <Input type="number" min={5} value={c.interval_max} onChange={(e) => set("interval_max", Math.max(5, Number(e.target.value) || 5))} />
          </div>
          <p className="text-xs text-muted">A random gap in this range looks more natural to carriers.</p>
        </div>
      </section>

      {/* AI */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-5">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={c.ai_replies} onChange={(e) => set("ai_replies", e.target.checked)} className="mt-0.5 h-4 w-4 accent-mint" />
          <span>
            <span className="font-medium">AI agent answers replies</span>
            <span className="block text-xs text-muted">Uses your playbook from the AI Agent page. Off: replies wait for you in the inbox.</span>
          </span>
        </label>
      </section>

      <div className="flex justify-end gap-3">
        <button name="intent" value="draft" className={buttonClass("ghost")}>
          Save as draft
        </button>
        <button name="intent" value="start" className={buttonClass("primary")}>
          {initial.id ? "Save and run" : "Start campaign"}
        </button>
      </div>
    </form>
  );
}
