import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { fullPlatform } from "@/lib/plan";
import { optOutPhone, saveUnderwritingNotes, setContactFlag } from "@/lib/actions";
import { formatPhone } from "@/lib/phone";
import { Thread } from "@/components/Thread";
import { Pill, Textarea, buttonClass } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/AutoSubmitSelect";

const TABS = [
  { key: "", label: "All" },
  { key: "positive", label: "Positive" },
  { key: "interested", label: "Interested" },
  { key: "neutral", label: "Neutral" },
  { key: "negative", label: "Negative" },
  { key: "booked", label: "Booked" },
];

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tag?: string; c?: string; q?: string }> }) {
  const { supabase, org } = await requireAgent();
  const full = await fullPlatform(org.id);
  const { tag = "", c, q = "" } = await searchParams;

  let list = supabase
    .from("contacts")
    .select("id, business_name, owner_name, sentiment_tag, last_inbound_at, last_outbound_at, ai_paused")
    .or("last_inbound_at.not.is.null,last_outbound_at.not.is.null")
    .order("last_inbound_at", { ascending: false, nullsFirst: false })
    .order("last_outbound_at", { ascending: false })
    .limit(200);
  if (tag) list = list.eq("sentiment_tag", tag);
  const term = q.replace(/[%,()]/g, " ").trim();
  if (term) list = list.or(`business_name.ilike.%${term}%,owner_name.ilike.%${term}%`);
  const { data: contacts } = await list;

  const selectedId = c ?? contacts?.[0]?.id;
  const { data: selected } = selectedId
    ? await supabase.from("contacts").select("*, contact_phones(*)").eq("id", selectedId).maybeSingle()
    : { data: null };
  const keep = { ...(tag ? { tag } : {}), ...(term ? { q: term } : {}) };
  const back = `/inbox?${new URLSearchParams({ ...keep, ...(selectedId ? { c: selectedId } : {}) })}`;

  return (
    <div className="-mx-6 -my-6 flex h-[calc(100vh-41px)]">
      {/* Conversation list */}
      <div className="flex w-80 shrink-0 flex-col border-r border-line bg-white">
        <form className="border-b border-line p-2">
          {tag ? <input type="hidden" name="tag" value={tag} /> : null}
          <input name="q" defaultValue={term} placeholder="Search conversations" className="w-full rounded-md border border-line bg-canvas px-3 py-1.5 text-sm outline-none focus:border-mint" />
        </form>
        <div className="flex flex-wrap gap-1 border-b border-line p-2">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/inbox?${new URLSearchParams({ ...(t.key ? { tag: t.key } : {}), ...(term ? { q: term } : {}) })}`}
              className={clsx(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                tag === t.key ? "bg-brand text-white" : "text-muted hover:bg-canvas",
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto">
          {(contacts ?? []).map((ct) => (
            <Link
              key={ct.id}
              href={`/inbox?${new URLSearchParams({ ...keep, c: ct.id })}`}
              className={clsx("block border-b border-line px-4 py-3 hover:bg-canvas", ct.id === selectedId && "bg-mint-50")}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-brand">{ct.business_name || ct.owner_name || "(unknown)"}</span>
                <Pill value={ct.sentiment_tag} />
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {ct.owner_name} · {new Date((ct.last_inbound_at ?? ct.last_outbound_at) as string).toLocaleDateString()}
                {ct.last_inbound_at ? " · replied" : ""}
              </div>
            </Link>
          ))}
          {(contacts ?? []).length === 0 ? <p className="p-4 text-sm text-muted">No conversations here yet.</p> : null}
        </div>
      </div>

      {/* Thread */}
      <div className="min-w-0 flex-1 bg-white">{selectedId ? (
          <Thread
            key={selectedId}
            contactId={selectedId}
            canCall={full}
            toolbar={
              selected ? (
                <div className="flex flex-wrap items-center gap-3 border-b border-line bg-mint-50/60 px-5 py-2 text-sm">
                  <span className="min-w-0 flex-1 text-brand-800">
                    <b>AI summary:</b> {selected.ai_summary ?? "No replies yet."}
                  </span>
                  <form action={setContactFlag} className="flex items-center gap-1.5">
                    <input type="hidden" name="contact_id" value={selected.id} />
                    <input type="hidden" name="back" value={back} />
                    <input type="hidden" name="action" value="set_tag" />
                    <label className="text-xs text-muted" htmlFor="mark-as">Mark as</label>
                    <AutoSubmitSelect id="mark-as" name="tag" defaultValue={selected.sentiment_tag} className="rounded-md border border-line bg-white px-2 py-1 text-xs">
                      {["new", "positive", "interested", "neutral", "negative", "booked"].map((t) => (
                        <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>
                      ))}
                    </AutoSubmitSelect>
                  </form>
                  {full ? <Link href={`/contacts/${selected.id}`} className="text-xs text-brand-600 hover:underline">Open record</Link> : null}
                  {selected.texting_status !== "opted_out" ? (
                    <form action={setContactFlag}>
                      <input type="hidden" name="contact_id" value={selected.id} />
                      <input type="hidden" name="back" value={back} />
                      <button name="action" value="opt_out_all" className="text-xs text-red-700 hover:underline">Opt them out</button>
                    </form>
                  ) : <span className="text-xs text-red-700">Opted out</span>}
                </div>
              ) : null
            }
          />
        ) : null}</div>

      {/* Side panel */}
      {selected ? (
        <aside className="w-80 shrink-0 space-y-5 overflow-y-auto border-l border-line bg-white p-4 text-sm">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Lead</h3>
            <dl className="space-y-1">
              <div><dt className="inline text-muted">Revenue/mo: </dt><dd className="inline">{selected.monthly_revenue ? `$${Number(selected.monthly_revenue).toLocaleString()}` : "—"}</dd></div>
              <div><dt className="inline text-muted">Time in business: </dt><dd className="inline">{selected.time_in_business ?? "—"}</dd></div>
              <div><dt className="inline text-muted">Notes: </dt><dd className="inline">{selected.notes ?? "—"}</dd></div>
            </dl>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Numbers</h3>
            {(selected.contact_phones as { id: string; phone_e164: string; priority: number; status: string }[])
              .sort((a, b) => a.priority - b.priority)
              .map((p) => (
                <form key={p.id} action={optOutPhone} className="flex items-center justify-between py-0.5">
                  <input type="hidden" name="phone_id" value={p.id} />
                  <input type="hidden" name="back" value={back} />
                  <span className={p.status === "opted_out" ? "text-red-600 line-through" : ""}>
                    P{p.priority} {formatPhone(p.phone_e164)} <span className="text-xs text-muted">{p.status}</span>
                  </span>
                  {p.status !== "opted_out" ? <button className="text-xs text-red-700 hover:underline">Opt out</button> : null}
                </form>
              ))}
          </div>
          <form action={setContactFlag} className="flex flex-wrap gap-1.5">
            <input type="hidden" name="contact_id" value={selected.id} />
            <input type="hidden" name="back" value={back} />
            <button name="action" value={selected.ai_paused ? "resume_ai" : "pause_ai"} className={buttonClass("ghost", "sm")}>
              {selected.ai_paused ? "Resume AI replies" : "Pause AI replies"}
            </button>
            <button name="action" value="stop_sequence" className={buttonClass("ghost", "sm")}>
              Stop sequence
            </button>
            <input type="hidden" name="tag" value="booked" />
            <button name="action" value="set_tag" className={buttonClass("accent", "sm")}>
              Mark booked
            </button>
          </form>
          <form action={saveUnderwritingNotes} className="space-y-2">
            <input type="hidden" name="contact_id" value={selected.id} />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Underwriting notes</h3>
            <Textarea name="underwriting_notes" rows={8} defaultValue={selected.underwriting_notes} placeholder="Bank statements, positions, NSFs, use of funds…" />
            <button className={buttonClass("primary", "sm")}>Save notes</button>
          </form>
        </aside>
      ) : null}
    </div>
  );
}
