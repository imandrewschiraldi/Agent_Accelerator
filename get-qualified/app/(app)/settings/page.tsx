import { requireAgent } from "@/lib/session";
import Link from "next/link";
import { saveColumnMap, savePacing } from "@/lib/actions";
import { FIELD_LABELS, MAPPED_FIELDS } from "@/lib/sheets/mapping";
import { readGoogleSheet } from "@/lib/sheets/google";
import { effectiveColumnMap } from "@/lib/sync";
import { Card, Field, Flash, Input, PageHeader, Select, buttonClass } from "@/components/ui";
import { UploadForm } from "@/components/UploadForm";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { agent } = await requireAgent();
  const sp = await searchParams;

  let headers: string[] = [];
  let headerError: string | null = null;
  if (agent.google_sheet_id) {
    try {
      const sheet = await readGoogleSheet(agent.org_id, agent.google_sheet_id, agent.google_sheet_tab);
      headers = (sheet.rows[0] ?? []).map((h) => String(h).trim()).filter(Boolean);
    } catch (err) {
      headerError = (err as Error).message;
    }
  }
  const map = effectiveColumnMap(headers, agent.sheet_column_map);

  return (
    <>
      <PageHeader title="Manage" subtitle="How your sheet maps into Get Qualified, file imports, and send pacing. Keys and connections live on Integrations." />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Import a file">
          <p className="mb-2 text-sm text-muted">
            An .xlsx or .csv with a header row. Rows already imported are skipped. To connect a Google Sheet, go to{" "}
            <Link href="/integrations" className="text-brand-600 underline">Integrations</Link>.
          </p>
          <UploadForm />
        </Card>

        <Card title="Column mapping">
          {headerError ? <p className="mb-3 text-sm text-red-700">{headerError}</p> : null}
          {headers.length === 0 ? (
            <p className="text-sm text-muted">Connect a sheet on Integrations to map its columns. Common names are matched automatically.</p>
          ) : (
            <form action={saveColumnMap} className="grid grid-cols-2 gap-3">
              {MAPPED_FIELDS.map((f) => (
                <Field key={f} label={FIELD_LABELS[f]}>
                  <Select name={`map_${f}`} defaultValue={map[f] ?? ""}>
                    <option value="">(not in sheet)</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
              <p className="col-span-2 text-xs text-muted">
                Every other column is kept and given to the AI as extra context. Rows dedupe on business name + Phone 1.
              </p>
              <div className="col-span-2">
                <button className={buttonClass("primary")}>Save mapping</button>
              </div>
            </form>
          )}
        </Card>

        <Card title="Send pacing">
          <form action={savePacing} className="grid grid-cols-3 gap-3">
            <Field label="Daily cap"><Input name="daily_send_cap" type="number" min={0} defaultValue={agent.daily_send_cap} /></Field>
            <Field label="Min gap (sec)"><Input name="send_interval_min_sec" type="number" min={5} defaultValue={agent.send_interval_min_sec} /></Field>
            <Field label="Max gap (sec)"><Input name="send_interval_max_sec" type="number" min={5} defaultValue={agent.send_interval_max_sec} /></Field>
            <p className="col-span-3 text-xs text-muted">Gaps between texts protect your line&apos;s reputation. The worker sends at most one text per minute per line.</p>
            <div className="col-span-3"><button className={buttonClass("primary")}>Save pacing</button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
