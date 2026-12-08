import { requireAgent } from "@/lib/session";
import { createAdvance, recordPayment } from "@/lib/actions";
import { Card, Field, Flash, Input, PageHeader, Select, Stat, buttonClass } from "@/components/ui";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function AdvancesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { supabase } = await requireAgent();
  const sp = await searchParams;
  const [{ data: advances }, { data: contacts }] = await Promise.all([
    supabase.from("funded_advances").select("*, contacts(business_name, owner_name)").order("funded_date", { ascending: false }),
    supabase
      .from("contacts")
      .select("id, business_name, owner_name")
      .in("sentiment_tag", ["interested", "positive", "booked"])
      .order("business_name")
      .limit(500),
  ]);
  const active = (advances ?? []).filter((a) => a.status === "active");
  const totalFunded = (advances ?? []).reduce((s, a) => s + Number(a.funded_amount), 0);
  const outstanding = active.reduce((s, a) => s + Number(a.remaining_balance), 0);
  const renewals = active.filter((a) => a.milestone_50_at).length;

  return (
    <>
      <PageHeader title="Funded Advances" subtitle="Closed deals: payback progress, payment confirmations and 50% paid-in renewal alerts." />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Funded volume" value={usd(totalFunded)} />
        <Stat label="Active advances" value={active.length} />
        <Stat label="Outstanding payback" value={usd(outstanding)} />
        <Stat label="Renewal eligible" value={renewals} hint="50%+ paid in" />
      </div>

      <Card className="mb-6 overflow-hidden">
        <div className="-m-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                {["Merchant", "Funded", "Factor", "Payback", "Payment", "Progress", "Next payment", "Status", "Record payment"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(advances ?? []).map((a) => {
                const payback = Number(a.payback_amount);
                const paid = payback - Number(a.remaining_balance);
                const pct = payback > 0 ? Math.round((paid / payback) * 100) : 0;
                const c = a.contacts as { business_name: string; owner_name: string } | null;
                return (
                  <tr key={a.id} className="border-t border-line">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-brand">{c?.business_name}</div>
                      <div className="text-xs text-muted">{a.funder_name ?? ""} · {a.funded_date}</div>
                    </td>
                    <td className="px-4 py-2.5">{usd(Number(a.funded_amount))}</td>
                    <td className="px-4 py-2.5">{Number(a.factor_rate).toFixed(2)}</td>
                    <td className="px-4 py-2.5">{usd(payback)}</td>
                    <td className="px-4 py-2.5">{usd(Number(a.payment_amount))} / {a.payment_frequency === "daily" ? "day" : "week"}</td>
                    <td className="px-4 py-2.5">
                      <div className="h-2 w-28 overflow-hidden rounded-full bg-canvas">
                        <div className="h-full bg-mint" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-0.5 text-xs text-muted">{pct}% · {usd(Number(a.remaining_balance))} left</div>
                    </td>
                    <td className="px-4 py-2.5">{a.next_payment_date ?? "—"}</td>
                    <td className="px-4 py-2.5 capitalize">{String(a.status).replace("_", " ")}{a.milestone_50_at && a.status === "active" ? " · renewal" : ""}</td>
                    <td className="px-4 py-2.5">
                      {a.status === "active" ? (
                        <form action={recordPayment} className="flex gap-1">
                          <input type="hidden" name="advance_id" value={a.id} />
                          <Input name="amount" type="number" step="0.01" defaultValue={Number(a.payment_amount)} className="w-24 py-1" />
                          <button className={buttonClass("accent", "sm")}>Log</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(advances ?? []).length === 0 ? <p className="p-6 text-sm text-muted">No funded advances yet.</p> : null}
        </div>
      </Card>

      <Card title="Add a funded advance">
        <form action={createAdvance} className="grid gap-4 md:grid-cols-3">
          <Field label="Merchant">
            <Select name="contact_id" required>
              {(contacts ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.business_name || c.owner_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Funder"><Input name="funder_name" placeholder="Funder name" /></Field>
          <Field label="Funded amount"><Input name="funded_amount" type="number" step="0.01" required /></Field>
          <Field label="Factor rate"><Input name="factor_rate" type="number" step="0.001" placeholder="1.32" required /></Field>
          <Field label="Payment frequency">
            <Select name="payment_frequency"><option value="daily">Daily ACH</option><option value="weekly">Weekly ACH</option></Select>
          </Field>
          <Field label="Payment amount"><Input name="payment_amount" type="number" step="0.01" required /></Field>
          <Field label="Funded date"><Input name="funded_date" type="date" /></Field>
          <Field label="First payment date"><Input name="next_payment_date" type="date" /></Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="notify_merchant_payments" className="h-4 w-4 accent-mint" /> Text the merchant payment confirmations
          </label>
          <div className="md:col-span-3">
            <button className={buttonClass("primary")}>Add advance</button>
            <span className="ml-3 text-xs text-muted">Payback = funded amount × factor rate.</span>
          </div>
        </form>
      </Card>
    </>
  );
}
