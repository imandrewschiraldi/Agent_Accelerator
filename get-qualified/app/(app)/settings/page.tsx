import { requireAgent } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { connectSheet, saveColumnMap, savePacing, saveSendblue, saveTwilio } from "@/lib/actions";
import { FIELD_LABELS, MAPPED_FIELDS } from "@/lib/sheets/mapping";
import { readGoogleSheet } from "@/lib/sheets/google";
import { effectiveColumnMap } from "@/lib/sync";
import { Card, Field, Flash, Input, PageHeader, Select, buttonClass } from "@/components/ui";
import { CopyButton } from "@/components/CopyButton";
import { UploadForm } from "@/components/UploadForm";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { agent } = await requireAgent();
  const sp = await searchParams;
  const serviceEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "(set GOOGLE_SERVICE_ACCOUNT_EMAIL)";
  const appUrl = process.env.APP_URL ?? "https://your-app";

  // Which secrets are already saved (never shown).
  const { data: secrets } = await adminDb()
    .from("agent_secrets")
    .select("sendblue_api_key, sendblue_api_secret, twilio_auth_token, twilio_api_key_secret")
    .eq("agent_id", agent.id)
    .maybeSingle();
  const saved = (k: keyof NonNullable<typeof secrets>) => (secrets?.[k] ? "Saved. Leave blank to keep." : undefined);

  let headers: string[] = [];
  let headerError: string | null = null;
  if (agent.google_sheet_id) {
    try {
      const sheet = await readGoogleSheet(agent.google_sheet_id, agent.google_sheet_tab);
      headers = (sheet.rows[0] ?? []).map((h) => String(h).trim()).filter(Boolean);
    } catch (err) {
      headerError = (err as Error).message;
    }
  }
  const map = effectiveColumnMap(headers, agent.sheet_column_map);

  return (
    <>
      <PageHeader title="Settings" subtitle="Your lead sheet, texting line and calling setup." />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="1. Google Sheet">
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>
              In Google Sheets, click <strong>Share</strong> and add this email as an <strong>Editor</strong> (Viewer works
              too, but then the Lead Data tab is read-only):
              <div className="mt-1 flex items-center gap-2">
                <code className="rounded bg-canvas px-2 py-1 text-xs text-brand">{serviceEmail}</code>
                <CopyButton text={serviceEmail} />
              </div>
            </li>
            <li>Paste the sheet&apos;s link below. We check access and run the first import.</li>
          </ol>
          <form action={connectSheet} className="space-y-3">
            <Field label="Sheet link">
              <Input
                name="sheet_url"
                required
                defaultValue={agent.google_sheet_id ? `https://docs.google.com/spreadsheets/d/${agent.google_sheet_id}` : ""}
                placeholder="https://docs.google.com/spreadsheets/d/…"
              />
            </Field>
            <Field label="Tab name" hint="Leave blank for the first tab.">
              <Input name="sheet_tab" defaultValue={agent.google_sheet_tab ?? ""} />
            </Field>
            <button className={buttonClass("primary")}>{agent.google_sheet_id ? "Reconnect sheet" : "Connect sheet"}</button>
          </form>
          {agent.google_sheet_id ? (
            <p className="mt-3 text-xs text-muted">
              Connected: <strong>{agent.sheet_title}</strong> · {agent.sheet_can_edit ? "editable from Lead Data" : "read-only"}
              {headerError ? <span className="block text-red-700">{headerError}</span> : null}
            </p>
          ) : null}
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="mb-2 text-sm font-semibold text-brand">Or import a file</h3>
            <p className="mb-2 text-xs text-muted">An .xlsx or .csv with a header row. Rows already imported are skipped.</p>
            <UploadForm />
          </div>
        </Card>

        <Card title="2. Column mapping">
          {headers.length === 0 ? (
            <p className="text-sm text-muted">Connect a sheet to map its columns. Common names are matched automatically.</p>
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

        <Card title="3. Sendblue (texting line)">
          <form action={saveSendblue} className="space-y-3">
            <Field label="Your Sendblue number">
              <Input name="sendblue_phone_number" defaultValue={agent.sendblue_phone_number ?? ""} placeholder="+15551234567" />
            </Field>
            <Field label="API key ID" hint={saved("sendblue_api_key")}>
              <Input name="sendblue_api_key" type="password" autoComplete="off" />
            </Field>
            <Field label="API secret key" hint={saved("sendblue_api_secret")}>
              <Input name="sendblue_api_secret" type="password" autoComplete="off" />
            </Field>
            <p className="text-xs text-muted">
              In Sendblue, set the inbound message webhook to{" "}
              <code className="rounded bg-canvas px-1">{appUrl}/api/webhooks/sendblue?token=…</code> (your admin has the token).
            </p>
            <button className={buttonClass("primary")}>Save Sendblue</button>
          </form>
        </Card>

        <Card title="4. Twilio (📞 calling from the same number)">
          <form action={saveTwilio} className="grid grid-cols-2 gap-3">
            <Field label="Account SID"><Input name="twilio_account_sid" defaultValue={agent.twilio_account_sid ?? ""} /></Field>
            <Field label="Auth token" hint={saved("twilio_auth_token")}><Input name="twilio_auth_token" type="password" autoComplete="off" /></Field>
            <Field label="API key SID"><Input name="twilio_api_key_sid" defaultValue={agent.twilio_api_key_sid ?? ""} /></Field>
            <Field label="API key secret" hint={saved("twilio_api_key_secret")}><Input name="twilio_api_key_secret" type="password" autoComplete="off" /></Field>
            <Field label="TwiML App SID"><Input name="twilio_twiml_app_sid" defaultValue={agent.twilio_twiml_app_sid ?? ""} /></Field>
            <div className="col-span-2 space-y-1 text-xs text-muted">
              <p>1. In Twilio, verify your Sendblue number as an Outgoing Caller ID.</p>
              <p>2. Create a TwiML App with Voice URL <code className="rounded bg-canvas px-1">{appUrl}/api/twilio/voice</code> (POST).</p>
              <p>3. Create an API key (Standard) and paste its SID and secret here.</p>
            </div>
            <div className="col-span-2"><button className={buttonClass("primary")}>Save Twilio</button></div>
          </form>
        </Card>

        <Card title="5. Send pacing">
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
