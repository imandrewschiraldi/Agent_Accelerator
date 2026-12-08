import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import type { ReactNode } from "react";
import { requireAgent } from "@/lib/session";
import {
  addSubmission, completeTask, deleteDocument, markWinningOffer, moveDealForm, openDeal, saveUnderwriting, updateSubmission,
} from "@/lib/crm-actions";
import { setContactFlag } from "@/lib/actions";
import { formatPhone } from "@/lib/phone";
import { DOC_CATEGORIES, DOC_LABELS, STAGES, STAGE_LABELS, type DealStage, type DocCategory } from "@/lib/stages";
import { ago, commission, dateTime, money } from "@/lib/format";
import { Card, Field, Flash, Input, Pill, Select, Textarea, buttonClass } from "@/components/ui";
import { Dialer } from "@/components/Dialer";
import { DocUpload } from "@/components/DocUpload";
import { TaskForm } from "@/components/TaskForm";
import { extractLine } from "@/lib/statements";
import type { StatementExtract } from "@/lib/ai";

const TABS = [
  { key: "timeline", label: "Timeline" },
  { key: "underwriting", label: "Underwriting & Docs" },
  { key: "submissions", label: "Lender Submissions" },
  { key: "tasks", label: "Tasks" },
];

type Phone = { id: string; phone_e164: string; priority: number; status: string };

export default async function ContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "timeline";
  const { supabase, org } = await requireAgent();
  const tz = org.timezone;

  const { data: contact } = await supabase.from("contacts").select("*, contact_phones(*)").eq("id", id).maybeSingle();
  if (!contact) notFound();
  const phones = (contact.contact_phones as Phone[]).sort((a, b) => a.priority - b.priority);

  const [{ data: deals }, { data: comms }, { data: history }, { data: docs }, { data: tasks }, { data: advances }] = await Promise.all([
    supabase.from("deals").select("*").eq("contact_id", id).order("created_at", { ascending: false }),
    supabase.from("communications").select("id, type, direction, body_or_transcript, status, ai_generated, duration_sec, recording_url, ai_summary, media_urls, created_at").eq("contact_id", id).order("created_at", { ascending: false }).limit(300),
    supabase.from("deal_stage_history").select("id, from_stage, to_stage, created_at, agents!deal_stage_history_changed_by_fkey(full_name)").eq("contact_id", id).order("created_at", { ascending: false }),
    supabase.from("documents").select("id, category, file_name, size_bytes, source, ai_status, ai_extract, created_at").eq("contact_id", id).order("created_at", { ascending: false }),
    supabase.from("tasks").select("id, title, due_at, done_at, created_at").eq("contact_id", id).order("due_at"),
    supabase.from("funded_advances").select("id, funder_name, funded_amount, remaining_balance, status, funded_date").eq("contact_id", id),
  ]);
  const deal = deals?.find((d) => d.stage !== "funded" && d.stage !== "dead") ?? deals?.[0] ?? null;
  const { data: subs } = deal
    ? await supabase.from("submissions").select("*").eq("deal_id", deal.id).order("submitted_at", { ascending: false })
    : { data: [] as Record<string, unknown>[] };

  const back = (t = tab) => `/contacts/${id}?tab=${t}`;
  const title = contact.business_name || contact.owner_name || "(no name)";

  const aiFilled = new Set<string>((deal?.ai_filled as string[] | null) ?? []);
  const aiLabel = (label: string, col: string) =>
    aiFilled.has(col) ? `${label} · AI filled, check it` : label;

  // Unified activity feed.
  type Ev = { at: string; icon: string; title: ReactNode; body?: ReactNode; tone?: string };
  const feed: Ev[] = [
    ...(comms ?? []).map((m): Ev => ({
      at: m.created_at as string,
      icon: m.type === "call" ? "📞" : m.direction === "inbound" ? "⬅" : "➡",
      title: m.type === "call"
        ? `${m.direction === "inbound" ? "Inbound" : "Outbound"} call${m.duration_sec ? ` · ${Math.round(Number(m.duration_sec) / 60)} min` : ""}${m.status ? ` · ${m.status}` : ""}`
        : `${m.direction === "inbound" ? "Text received" : m.ai_generated ? "AI text sent" : "Text sent"}${m.status && m.direction === "outbound" ? ` · ${m.status}` : ""}`,
      body: m.type === "call" ? (
        <>
          {m.ai_summary ? <div className="whitespace-pre-line"><span className="mr-1 rounded bg-mint-50 px-1 text-[10px] font-semibold text-brand">AI summary</span>{m.ai_summary as string}</div> : null}
          {m.body_or_transcript ? (
            m.ai_summary ? (
              <details className="mt-1"><summary className="cursor-pointer text-xs text-muted">Transcript</summary><div className="whitespace-pre-line text-xs">{m.body_or_transcript as string}</div></details>
            ) : <div>{m.body_or_transcript as string}</div>
          ) : null}
          {m.recording_url ? <a href={`/api/recording/${m.id}`} className="text-brand-600 underline">Recording</a> : null}
        </>
      ) : (
        <>
          {m.body_or_transcript as string}
          {(m.media_urls as string[] | null)?.length ? <div className="text-xs text-muted">📎 Files saved to Underwriting &amp; Docs</div> : null}
        </>
      ),
      tone: m.direction === "inbound" ? "bg-mint-50" : undefined,
    })),
    ...(history ?? []).map((h): Ev => {
      const who = (Array.isArray(h.agents) ? h.agents[0] : h.agents) as { full_name?: string } | null;
      return {
        at: h.created_at as string,
        icon: "▥",
        title: `Stage: ${h.from_stage ? `${STAGE_LABELS[h.from_stage as DealStage]} → ` : ""}${STAGE_LABELS[h.to_stage as DealStage]}`,
        body: who?.full_name ? `by ${who.full_name}` : "automatic",
      };
    }),
    ...(docs ?? []).map((d): Ev => ({ at: d.created_at as string, icon: "📄", title: `${DOC_LABELS[d.category as DocCategory]} ${d.source === "text" ? "received by text" : "uploaded"}`, body: d.file_name as string })),
    ...(tasks ?? []).flatMap((t): Ev[] => [
      { at: t.created_at as string, icon: "✓", title: `Task created: ${t.title}`, body: `Due ${dateTime(t.due_at as string, tz)}` },
      ...(t.done_at ? [{ at: t.done_at as string, icon: "✔", title: `Task done: ${t.title}` }] : []),
    ]),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className="mb-1 text-sm"><Link href="/contacts" className="text-muted hover:text-brand">← Contacts</Link></div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-brand">{title}</h1>
          <p className="mt-1 text-sm text-muted">
            {contact.owner_name}{contact.state ? ` · ${contact.state}` : ""}{contact.monthly_revenue ? ` · ${money(contact.monthly_revenue)}/mo` : ""}
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <Pill value={contact.texting_status} />
            <Pill value={contact.sentiment_tag} />
            {phones.map((p) => (
              <span key={p.id} className={clsx("rounded-full bg-canvas px-2 py-0.5", p.status === "opted_out" && "text-red-600 line-through")}>
                P{p.priority} {formatPhone(p.phone_e164)}
              </span>
            ))}
            <Link href={`/inbox?c=${id}`} className="rounded-full bg-brand px-2 py-0.5 text-white">Open conversation</Link>
          </div>
          {contact.ai_summary ? <p className="mt-2 max-w-2xl rounded-md bg-mint-50 px-3 py-1.5 text-sm text-brand-800"><b>AI summary:</b> {contact.ai_summary}</p> : null}
        </div>
        <div className="w-72">
          <Dialer contactId={id} phones={phones} />
        </div>
      </div>

      <Flash ok={sp.ok} error={sp.error} />

      {/* Deal strip */}
      <Card className="mb-5">
        {deal ? (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <form action={moveDealForm} className="flex items-center gap-2">
              <input type="hidden" name="deal_id" value={deal.id} />
              <input type="hidden" name="back" value={back()} />
              <Select name="stage" defaultValue={deal.stage} className="w-56">
                {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
              </Select>
              <button className={buttonClass("primary", "sm")}>Move</button>
            </form>
            <Metric label="Requested" value={money(deal.amount_requested)} />
            <Metric label="Est. commission" value={money(commission(deal.amount_requested, deal.commission_points))} hint={`${deal.commission_points} pts`} />
            <Metric label="In stage since" value={ago(deal.stage_changed_at)} />
            <Metric label="Last activity" value={ago(deal.last_activity_at)} />
            {deal.stage === "dead" && deal.dead_reason ? <Metric label="Dead reason" value={deal.dead_reason} /> : null}
            {(deal.stage === "funded" || deal.stage === "dead") ? (
              <form action={openDeal}>
                <input type="hidden" name="contact_id" value={id} />
                <input type="hidden" name="back" value={back()} />
                <button className={buttonClass("ghost", "sm")}>Start a new deal</button>
              </form>
            ) : null}
          </div>
        ) : (
          <form action={openDeal} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="contact_id" value={id} />
            <input type="hidden" name="back" value={back()} />
            <p className="w-full text-sm text-muted">No deal yet for this contact.</p>
            <Field label="Amount requested"><Input name="amount_requested" placeholder="$50,000" /></Field>
            <Field label="Stage">
              <Select name="stage" defaultValue="new_lead">
                {STAGES.filter((s) => s !== "funded" && s !== "dead").map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
              </Select>
            </Field>
            <button className={buttonClass("accent")}>Open deal</button>
          </form>
        )}
      </Card>

      <div className="mb-4 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link key={t.key} href={back(t.key)} className={clsx("-mb-px border-b-2 px-4 py-2 text-sm", tab === t.key ? "border-mint font-medium text-brand" : "border-transparent text-muted hover:text-brand")}>
            {t.label}
            {t.key === "submissions" && subs?.length ? <span className="ml-1.5 text-xs text-muted">{subs.length}</span> : null}
            {t.key === "tasks" ? <span className="ml-1.5 text-xs text-muted">{(tasks ?? []).filter((x) => !x.done_at).length || ""}</span> : null}
          </Link>
        ))}
      </div>

      {tab === "timeline" ? (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2" title="Activity">
            <ol className="space-y-3">
              {feed.map((e, i) => (
                <li key={i} className={clsx("flex gap-3 rounded-lg px-3 py-2", e.tone)}>
                  <span className="w-5 shrink-0 text-center">{e.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="font-medium text-brand">{e.title}</span>
                      <span className="shrink-0 text-xs text-muted">{dateTime(e.at, tz)}</span>
                    </div>
                    {e.body ? <div className="whitespace-pre-wrap text-sm text-ink/80">{e.body}</div> : null}
                  </div>
                </li>
              ))}
              {!feed.length ? <p className="text-sm text-muted">No activity yet.</p> : null}
            </ol>
          </Card>
          <div className="space-y-5">
            <Card title="Lead details">
              <dl className="space-y-1.5 text-sm">
                <Row k="Time in business" v={contact.time_in_business} />
                <Row k="Notes" v={contact.notes} />
                {Object.entries((contact.extra as Record<string, unknown>) ?? {}).slice(0, 20).map(([k, v]) => <Row key={k} k={k} v={String(v ?? "")} />)}
              </dl>
            </Card>
            {advances?.length ? (
              <Card title="Funded advances">
                {advances.map((a) => (
                  <Link key={a.id} href="/advances" className="block text-sm hover:underline">
                    {a.funder_name} · {money(a.funded_amount)} · {money(a.remaining_balance)} left · {a.status}
                  </Link>
                ))}
              </Card>
            ) : null}
            <form action={setContactFlag}>
              <input type="hidden" name="contact_id" value={id} />
              <input type="hidden" name="back" value={back()} />
              <button name="action" value={contact.ai_paused ? "resume_ai" : "pause_ai"} className={buttonClass("ghost", "sm")}>
                {contact.ai_paused ? "Resume AI replies" : "Pause AI replies"}
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {tab === "underwriting" ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Underwriting">
            {deal ? (
              <form action={saveUnderwriting} className="grid grid-cols-2 gap-3">
                <input type="hidden" name="deal_id" value={deal.id} />
                <input type="hidden" name="back" value={`${back()}&ok=Saved`} />
                <Field label={aiLabel("Amount requested", "amount_requested")}><Input name="amount_requested" defaultValue={deal.amount_requested ?? ""} /></Field>
                <Field label="Commission points"><Input name="commission_points" defaultValue={deal.commission_points ?? 8} /></Field>
                <Field label={aiLabel("Monthly gross revenue", "monthly_gross_revenue")}><Input name="monthly_gross_revenue" defaultValue={deal.monthly_gross_revenue ?? contact.monthly_revenue ?? ""} /></Field>
                <Field label={aiLabel("Average daily balance", "avg_daily_balance")}><Input name="avg_daily_balance" defaultValue={deal.avg_daily_balance ?? ""} /></Field>
                <Field label={aiLabel("NSF count", "nsf_count")}><Input name="nsf_count" defaultValue={deal.nsf_count ?? ""} /></Field>
                <Field label={aiLabel("Existing positions", "existing_positions")}><Input name="existing_positions" defaultValue={deal.existing_positions ?? ""} /></Field>
                <Field label={aiLabel("Time in business", "time_in_business")}><Input name="time_in_business" defaultValue={deal.time_in_business ?? contact.time_in_business ?? ""} /></Field>
                <Field label={aiLabel("Credit score", "credit_score")}><Input name="credit_score" defaultValue={deal.credit_score ?? ""} /></Field>
                <div className="col-span-2"><Field label={aiLabel("Use of funds", "use_of_funds")}><Textarea name="use_of_funds" rows={2} defaultValue={deal.use_of_funds ?? ""} /></Field></div>
                <div className="col-span-2"><button className={buttonClass("primary")}>Save underwriting</button></div>
              </form>
            ) : <p className="text-sm text-muted">Open a deal above to track underwriting.</p>}
          </Card>
          <Card title="Document vault">
            <DocUpload contactId={id} />
            <div className="mt-4 space-y-4">
              {DOC_CATEGORIES.map((cat) => {
                const list = (docs ?? []).filter((d) => d.category === cat);
                return (
                  <div key={cat}>
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      <span className={clsx("h-2 w-2 rounded-full", list.length ? "bg-mint" : "bg-line")} />
                      {DOC_LABELS[cat]} <span className="font-normal">({list.length})</span>
                    </div>
                    {list.map((d) => (
                      <form key={d.id} action={deleteDocument} className="flex items-center justify-between border-b border-line py-1.5 text-sm">
                        <input type="hidden" name="document_id" value={d.id} />
                        <input type="hidden" name="back" value={back()} />
                        <span className="min-w-0">
                          <a href={`/api/documents/${d.id}`} target="_blank" className="block truncate text-brand hover:underline">{d.file_name}</a>
                          {d.ai_status === "pending" ? <span className="block text-xs text-muted">AI is reading this…</span> : null}
                          {d.ai_status === "done" || d.ai_status === "error" ? (
                            <span className={clsx("block text-xs", d.ai_status === "error" ? "text-red-700" : "text-muted")}>
                              {extractLine(d.ai_extract as StatementExtract | null)}
                              {((d.ai_extract as StatementExtract | null)?.flags ?? []).length ? (
                                <span className="block text-amber-700">⚠ {((d.ai_extract as StatementExtract).flags ?? []).join(" · ")}</span>
                              ) : null}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 items-center gap-3 text-xs text-muted">
                          {d.source === "text" ? "By text · " : ""}
                          {d.size_bytes ? `${Math.max(1, Math.round(Number(d.size_bytes) / 1024))} KB` : ""} · {dateTime(d.created_at as string, tz)}
                          <button className="text-red-700 hover:underline">Delete</button>
                        </span>
                      </form>
                    ))}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "submissions" ? (
        deal ? (
          <div className="space-y-5">
            <Card title="Lender submissions">
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                    <tr>{["Lender", "Offer", "Factor", "Term (days)", "Frequency", "Payment", "Status", ""].map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {(subs ?? []).map((s) => (
                      <tr key={s.id as string} className={clsx("border-t border-line align-top", s.is_winning ? "bg-mint-50" : "")}>
                        <td className="px-4 py-2 font-medium text-brand">{s.lender_name as string}{s.is_winning ? <span className="ml-2 rounded-full bg-mint px-2 text-xs text-brand-900">Winning</span> : null}</td>
                        <td colSpan={6} className="px-4 py-2">
                          <form action={updateSubmission} className="grid grid-cols-6 gap-2">
                            <input type="hidden" name="submission_id" value={s.id as string} />
                            <input type="hidden" name="back" value={back()} />
                            <Input name="offer_amount" defaultValue={(s.offer_amount as number) ?? ""} placeholder="$" />
                            <Input name="factor_rate" defaultValue={(s.factor_rate as number) ?? ""} placeholder="1.35" />
                            <Input name="term_days" defaultValue={(s.term_days as number) ?? ""} placeholder="120" />
                            <span className="self-center capitalize">{s.payment_frequency as string}</span>
                            <Input name="payment_amount" defaultValue={(s.payment_amount as number) ?? ""} placeholder="auto" />
                            <div className="flex gap-1">
                              <Select name="status" defaultValue={s.status as string}>
                                <option value="pending">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="counter_offer">Counter</option>
                                <option value="declined">Declined</option>
                              </Select>
                              <button className={buttonClass("ghost", "sm")}>Save</button>
                            </div>
                          </form>
                        </td>
                        <td className="px-4 py-2">
                          {!s.is_winning && s.status !== "declined" ? (
                            <form action={markWinningOffer}>
                              <input type="hidden" name="submission_id" value={s.id as string} />
                              <input type="hidden" name="back" value={`${back()}&ok=${encodeURIComponent("Marked as winning offer — Funded Advance created.")}`} />
                              <button className={buttonClass("accent", "sm")}>Mark as Winning Offer</button>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                    {!subs?.length ? <tr><td colSpan={8} className="px-4 py-4 text-muted">No submissions yet.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card title="Add a submission">
              <form action={addSubmission} className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <input type="hidden" name="deal_id" value={deal.id} />
                <input type="hidden" name="back" value={back()} />
                <Field label="Lender"><Input name="lender_name" required placeholder="Lender name" /></Field>
                <Field label="Offer amount"><Input name="offer_amount" placeholder="$40,000" /></Field>
                <Field label="Factor rate"><Input name="factor_rate" placeholder="1.35" /></Field>
                <Field label="Term (days)"><Input name="term_days" placeholder="120" /></Field>
                <Field label="Frequency">
                  <Select name="payment_frequency" defaultValue="daily"><option value="daily">Daily</option><option value="weekly">Weekly</option></Select>
                </Field>
                <Field label="Payment (optional)"><Input name="payment_amount" placeholder="auto-calculated" /></Field>
                <Field label="Status">
                  <Select name="status" defaultValue="pending">
                    <option value="pending">Pending</option><option value="approved">Approved</option><option value="counter_offer">Counter offer</option><option value="declined">Declined</option>
                  </Select>
                </Field>
                <Field label="Notes"><Input name="notes" /></Field>
                <div className="col-span-full"><button className={buttonClass("primary")}>Add submission</button></div>
              </form>
            </Card>
          </div>
        ) : <Card><p className="text-sm text-muted">Open a deal above to track lender submissions.</p></Card>
      ) : null}

      {tab === "tasks" ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Tasks & callbacks">
            <ul className="divide-y divide-line">
              {(tasks ?? []).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className={t.done_at ? "text-muted line-through" : ""}>{t.title}</span>
                  <span className="flex items-center gap-3 text-xs text-muted">
                    {dateTime(t.due_at as string, tz)}
                    <form action={completeTask}>
                      <input type="hidden" name="task_id" value={t.id} />
                      <input type="hidden" name="back" value={back()} />
                      {t.done_at ? <input type="hidden" name="undo" value="1" /> : null}
                      <button className={buttonClass(t.done_at ? "ghost" : "accent", "sm")}>{t.done_at ? "Undo" : "Done"}</button>
                    </form>
                  </span>
                </li>
              ))}
              {!tasks?.length ? <li className="py-2 text-sm text-muted">No tasks yet.</li> : null}
            </ul>
          </Card>
          <Card title="New task / callback">
            <TaskForm contactId={id} dealId={deal?.id} back={back()} />
          </Card>
        </div>
      ) : null}
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="font-semibold text-brand">{value} {hint ? <span className="text-xs font-normal text-muted">{hint}</span> : null}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string | null | undefined }) {
  if (!v) return null;
  return <div><dt className="inline text-muted">{k}: </dt><dd className="inline">{v}</dd></div>;
}
