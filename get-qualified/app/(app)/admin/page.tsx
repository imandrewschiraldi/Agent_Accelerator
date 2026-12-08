import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/session";
import { createAgentAccount, setAgentSplit, setAgentStatus, updateOrg } from "@/lib/actions";
import { Card, Field, Flash, Input, PageHeader, Select, buttonClass } from "@/components/ui";

const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles"];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  if (agent.role !== "admin") redirect("/inbox");
  const sp = await searchParams;
  const { data: agents } = await supabase.from("agents").select("*").order("full_name");

  return (
    <>
      <PageHeader title="Admin" subtitle="Agency settings and team accounts." />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Agency">
          <form action={updateOrg} className="grid grid-cols-2 gap-3">
            <Field label="Agency name"><Input name="name" defaultValue={org.name} /></Field>
            <Field label="Time zone">
              <Select name="timezone" defaultValue={org.timezone}>
                {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
              </Select>
            </Field>
            <Field label="Daily blast time"><Input name="sync_time" type="time" defaultValue={org.sync_time} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name="sync_weekdays_only" defaultChecked={org.sync_weekdays_only} className="h-4 w-4 accent-mint" /> Weekdays only
            </label>
            <Field label="Texting starts (local hour)" hint="In each lead's own time zone"><Input name="quiet_hours_end" type="number" min={6} max={12} defaultValue={org.quiet_hours_end} /></Field>
            <Field label="Texting stops (local hour)"><Input name="quiet_hours_start" type="number" min={17} max={21} defaultValue={org.quiet_hours_start} /></Field>
            <label className="col-span-2 flex items-start gap-2 text-sm">
              <input type="checkbox" name="require_consent" defaultChecked={org.require_consent} className="mt-0.5 h-4 w-4 accent-mint" />
              <span>
                Only text rows with consent recorded
                <span className="block text-xs text-muted">
                  Keeps the automatic blast to leads with a consent value in the sheet&apos;s consent column. Turn off only if
                  you have consent for every lead some other way.
                </span>
              </span>
            </label>
            <div className="col-span-2"><button className={buttonClass("primary")}>Save agency settings</button></div>
          </form>
        </Card>

        <Card title="Add an agent">
          <form action={createAgentAccount} className="grid grid-cols-2 gap-3">
            <Field label="Full name"><Input name="full_name" required /></Field>
            <Field label="Email"><Input name="email" type="email" required /></Field>
            <Field label="Temporary password" hint="10+ characters"><Input name="password" type="text" minLength={10} required /></Field>
            <Field label="Role">
              <Select name="role"><option value="agent">Agent</option><option value="admin">Admin</option></Select>
            </Field>
            <div className="col-span-2"><button className={buttonClass("primary")}>Create account</button></div>
          </form>
        </Card>

        <Card title="Team" className="xl:col-span-2">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Sheet</th><th>Line</th><th>Split</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {(agents ?? []).map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="py-2 font-medium text-brand">{a.full_name}</td>
                  <td>{a.email}</td>
                  <td className="capitalize">{a.role}</td>
                  <td>{a.google_sheet_id ? "Connected" : "—"}</td>
                  <td>{a.sendblue_phone_number ?? "—"}</td>
                  <td>
                    <form action={setAgentSplit} className="flex items-center gap-1">
                      <input type="hidden" name="agent_id" value={a.id} />
                      <input name="commission_split_pct" defaultValue={a.commission_split_pct ?? 50} className="w-14 rounded border border-line px-1.5 py-0.5 text-sm" aria-label="Commission split %" />
                      <span className="text-muted">%</span>
                      <button className="text-xs text-brand-600 hover:underline">Save</button>
                    </form>
                  </td>
                  <td>{a.active ? "Active" : "Deactivated"}</td>
                  <td>
                    {a.id !== agent.id ? (
                      <form action={setAgentStatus} className="flex justify-end gap-1">
                        <input type="hidden" name="agent_id" value={a.id} />
                        <button name="action" value={a.active ? "deactivate" : "activate"} className={buttonClass("ghost", "sm")}>
                          {a.active ? "Deactivate" : "Activate"}
                        </button>
                        <button name="action" value={a.role === "admin" ? "make_agent" : "make_admin"} className={buttonClass("ghost", "sm")}>
                          {a.role === "admin" ? "Make agent" : "Make admin"}
                        </button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
