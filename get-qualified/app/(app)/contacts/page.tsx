import Link from "next/link";
import { requireAgent } from "@/lib/session";
import { setContactFlag } from "@/lib/actions";
import { formatPhone } from "@/lib/phone";
import { Card, Input, PageHeader, Pill, Select, buttonClass } from "@/components/ui";

const PAGE = 100;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { supabase } = await requireAgent();
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);

  let query = supabase
    .from("contacts")
    .select("*, contact_phones(id, phone_e164, priority, status)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (sp.status) query = query.eq("texting_status", sp.status);
  if (sp.q) {
    const q = sp.q.replace(/[%,()]/g, " ").trim();
    query = query.or(`business_name.ilike.%${q}%,owner_name.ilike.%${q}%`);
  }
  const { data: contacts, count } = await query;
  const back = `/contacts?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString()}`;

  return (
    <>
      <PageHeader title="Contacts" subtitle={`${count ?? 0} contacts from your sheet and uploads.`} />
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={sp.q} placeholder="Search business or owner" className="max-w-xs" />
        <Select name="status" defaultValue={sp.status ?? ""} className="max-w-[180px]">
          <option value="">All statuses</option>
          <option value="untexted">Un-texted</option>
          <option value="queued">Queued</option>
          <option value="texted">Texted</option>
          <option value="replied">Replied</option>
          <option value="opted_out">Opted out</option>
          <option value="skipped">Skipped</option>
        </Select>
        <button className={buttonClass("primary")}>Filter</button>
      </form>
      <Card className="overflow-hidden">
        <div className="-m-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                {["Business", "Owner", "Phones", "Revenue / mo", "State", "Status", "Tag", ""].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(contacts ?? []).map((c) => (
                <tr key={c.id} className="border-t border-line align-top">
                  <td className="px-4 py-2.5">
                    <Link href={`/contacts/${c.id}`} className="font-medium text-brand hover:underline">
                      {c.business_name || "(no name)"}
                    </Link>
                    {c.notes ? <div className="max-w-xs truncate text-xs text-muted">{c.notes}</div> : null}
                  </td>
                  <td className="px-4 py-2.5">{c.owner_name}</td>
                  <td className="px-4 py-2.5 text-xs">
                    {(c.contact_phones as { id: string; phone_e164: string; priority: number; status: string }[])
                      .sort((a, b) => a.priority - b.priority)
                      .map((p) => (
                        <div key={p.id} className={p.status === "opted_out" ? "text-red-600 line-through" : ""}>
                          <span className="text-muted">P{p.priority}</span> {formatPhone(p.phone_e164)}
                        </div>
                      ))}
                  </td>
                  <td className="px-4 py-2.5">{c.monthly_revenue ? `$${Number(c.monthly_revenue).toLocaleString()}` : "—"}</td>
                  <td className="px-4 py-2.5">{c.state ?? "—"}</td>
                  <td className="px-4 py-2.5">
                    <Pill value={c.texting_status} title={c.skip_reason ?? undefined} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Pill value={c.sentiment_tag} />
                  </td>
                  <td className="px-4 py-2.5">
                    <form action={setContactFlag} className="flex flex-wrap gap-1">
                      <input type="hidden" name="contact_id" value={c.id} />
                      <input type="hidden" name="back" value={back} />
                      {c.is_texted ? (
                        <button name="action" value="mark_untexted" className={buttonClass("ghost", "sm")}>
                          Mark un-texted
                        </button>
                      ) : (
                        <button name="action" value="mark_texted" className={buttonClass("ghost", "sm")}>
                          Mark texted
                        </button>
                      )}
                      <button name="action" value={c.ai_paused ? "resume_ai" : "pause_ai"} className={buttonClass("ghost", "sm")}>
                        {c.ai_paused ? "Resume AI" : "Pause AI"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(contacts ?? []).length === 0 ? <p className="p-6 text-sm text-muted">No contacts yet. Connect your sheet on Integrations.</p> : null}
        </div>
      </Card>
      <div className="mt-3 flex gap-2 text-sm">
        {page > 0 ? (
          <Link className={buttonClass("ghost", "sm")} href={`/contacts?${new URLSearchParams({ ...sp, page: String(page - 1) } as Record<string, string>)}`}>
            Previous
          </Link>
        ) : null}
        {(count ?? 0) > (page + 1) * PAGE ? (
          <Link className={buttonClass("ghost", "sm")} href={`/contacts?${new URLSearchParams({ ...sp, page: String(page + 1) } as Record<string, string>)}`}>
            Next
          </Link>
        ) : null}
      </div>
    </>
  );
}
