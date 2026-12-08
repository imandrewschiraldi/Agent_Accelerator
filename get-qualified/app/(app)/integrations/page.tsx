import clsx from "clsx";
import type { ReactNode } from "react";
import { requireAgent } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { connectSheet, saveAgentClaudeKey, saveCompanyIntegrations, saveSendblue, saveTwilio } from "@/lib/actions";
import { googleServiceAccount, orgSecrets } from "@/lib/integrations";
import { fullPlatform } from "@/lib/plan";
import { Card, Field, Flash, Input, PageHeader, Textarea, buttonClass } from "@/components/ui";
import { CopyButton } from "@/components/CopyButton";

function Status({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className={clsx("rounded-full px-2 py-0.5 text-xs font-medium", ok ? "bg-mint-100 text-brand-900" : "bg-amber-50 text-amber-800")}>
      {label ?? (ok ? "Connected" : "Not set up")}
    </span>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-xs">
      {label ? <div className="mb-1 text-muted">{label}</div> : null}
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-canvas px-2 py-1 text-brand">{value}</code>
        <CopyButton text={value} />
      </div>
    </div>
  );
}

function Section({ title, status, children }: { title: string; status: ReactNode; children: ReactNode }) {
  return (
    <Card title={<span className="flex items-center justify-between gap-3">{title} {status}</span>}>
      {children}
    </Card>
  );
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { agent, org } = await requireAgent();
  const sp = await searchParams;
  const isAdmin = agent.role === "admin";
  const appUrl = process.env.APP_URL ?? "https://your-app";

  const [{ data: secrets }, account, company, full] = await Promise.all([
    adminDb()
      .from("agent_secrets")
      .select("sendblue_api_key, sendblue_api_secret, twilio_auth_token, twilio_api_key_secret, anthropic_api_key")
      .eq("agent_id", agent.id)
      .maybeSingle(),
    googleServiceAccount(org.id),
    orgSecrets(org.id),
    fullPlatform(org.id),
  ]);
  const has = (k: keyof NonNullable<typeof secrets>) => !!secrets?.[k];
  const savedHint = (k: keyof NonNullable<typeof secrets>) => (has(k) ? "Saved. Leave blank to keep it." : undefined);

  const sendblueOk = !!agent.sendblue_phone_number && has("sendblue_api_key") && has("sendblue_api_secret");
  const twilioOk = !!agent.twilio_account_sid && !!agent.twilio_api_key_sid && !!agent.twilio_twiml_app_sid && has("twilio_api_key_secret");
  const companyClaude = company.anthropicApiKey ? "app" : process.env.ANTHROPIC_API_KEY ? "env" : null;
  const companyGoogle = company.googleEmail && company.googlePrivateKey ? "app" : process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ? "env" : null;

  const { data: agents } = isAdmin
    ? await adminDb().from("agents").select("id, full_name").eq("org_id", org.id).eq("active", true).order("full_name")
    : { data: [] as { id: string; full_name: string }[] };

  return (
    <>
      <PageHeader title="Integrations" subtitle="Connect the accounts Get Qualified uses. Keys are encrypted and never shown again after saving." />
      <Flash ok={sp.ok} error={sp.error} />

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        {[
          ["Google Sheet", !!agent.google_sheet_id],
          ["Sendblue", sendblueOk],
          ...(full ? [["Twilio calling", twilioOk]] : []),
          ["Claude AI", has("anthropic_api_key") || !!companyClaude],
        ].map(([label, ok]) => (
          <span key={label as string} className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-1.5">
            <span className={clsx("h-2 w-2 rounded-full", ok ? "bg-mint" : "bg-amber-400")} />
            {label}
          </span>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Your integrations</h2>
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Google Sheet (your leads)" status={<Status ok={!!agent.google_sheet_id} />}>
          {account ? (
            <ol className="mb-4 list-decimal space-y-2 pl-5 text-sm text-muted">
              <li>
                In Google Sheets, click <strong>Share</strong> and add this email as an <strong>Editor</strong>:
                <div className="mt-1 flex items-center gap-2">
                  <code className="rounded bg-canvas px-2 py-1 text-xs text-brand">{account.email}</code>
                  <CopyButton text={account.email} />
                </div>
              </li>
              <li>Paste the sheet&apos;s link below. We check access and run the first import.</li>
            </ol>
          ) : (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Your admin needs to add the company Google account below before you can connect a sheet.
            </p>
          )}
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
            <button className={buttonClass("primary")} disabled={!account}>{agent.google_sheet_id ? "Reconnect sheet" : "Connect sheet"}</button>
          </form>
          {agent.google_sheet_id ? (
            <p className="mt-3 text-xs text-muted">
              Connected: <strong>{agent.sheet_title}</strong> · {agent.sheet_can_edit ? "editable from Outbound Leads" : "read-only (share as Editor to edit in the app)"}.
              Column mapping and file uploads are under Manage.
            </p>
          ) : null}
        </Section>

        <Section title="Sendblue (your texting line)" status={<Status ok={sendblueOk} />}>
          <form action={saveSendblue} className="space-y-3">
            <Field label="Your Sendblue number">
              <Input name="sendblue_phone_number" defaultValue={agent.sendblue_phone_number ?? ""} placeholder="+15551234567" />
            </Field>
            <Field label="API key ID" hint={savedHint("sendblue_api_key")}>
              <Input name="sendblue_api_key" type="password" autoComplete="off" />
            </Field>
            <Field label="API secret key" hint={savedHint("sendblue_api_secret")}>
              <Input name="sendblue_api_secret" type="password" autoComplete="off" />
            </Field>
            <p className="text-xs text-muted">Find these in the Sendblue dashboard under API settings.</p>
            <button className={buttonClass("primary")}>Save Sendblue</button>
          </form>
        </Section>

        {full ? (
        <Section title="Twilio (📞 calling from your number)" status={<Status ok={twilioOk} label={twilioOk ? "Connected" : "Optional"} />}>
          <form action={saveTwilio} className="grid grid-cols-2 gap-3">
            <Field label="Account SID"><Input name="twilio_account_sid" defaultValue={agent.twilio_account_sid ?? ""} /></Field>
            <Field label="Auth token" hint={savedHint("twilio_auth_token")}><Input name="twilio_auth_token" type="password" autoComplete="off" /></Field>
            <Field label="API key SID"><Input name="twilio_api_key_sid" defaultValue={agent.twilio_api_key_sid ?? ""} /></Field>
            <Field label="API key secret" hint={savedHint("twilio_api_key_secret")}><Input name="twilio_api_key_secret" type="password" autoComplete="off" /></Field>
            <Field label="TwiML App SID"><Input name="twilio_twiml_app_sid" defaultValue={agent.twilio_twiml_app_sid ?? ""} /></Field>
            <div className="col-span-2 space-y-1 text-xs text-muted">
              <p>1. In Twilio, verify your Sendblue number as an Outgoing Caller ID.</p>
              <p>2. Create a TwiML App with this Voice URL (POST):</p>
              <CopyRow label="" value={`${appUrl}/api/twilio/voice`} />
              <p>3. Create an API key (Standard) and paste its SID and secret here.</p>
            </div>
            <div className="col-span-2"><button className={buttonClass("primary")}>Save Twilio</button></div>
          </form>
        </Section>
        ) : null}

        <Section
          title="Claude AI (your own key)"
          status={<Status ok={has("anthropic_api_key") || !!companyClaude} label={has("anthropic_api_key") ? "Your key" : companyClaude ? "Using company key" : "Not set up"} />}
        >
          <p className="mb-3 text-sm text-muted">
            Optional. Add your own key from <strong>console.anthropic.com → API keys</strong> if you pay for your own AI usage.
            Without one, your texts use the company key.
          </p>
          <form action={saveAgentClaudeKey} className="space-y-3">
            <Field label="Claude API key" hint={savedHint("anthropic_api_key")}>
              <Input name="anthropic_api_key" type="password" autoComplete="off" placeholder="sk-ant-…" />
            </Field>
            <div className="flex gap-2">
              <button className={buttonClass("primary")}>Save key</button>
              {has("anthropic_api_key") ? (
                <button name="remove" value="1" className={buttonClass("ghost")}>Remove my key</button>
              ) : null}
            </div>
          </form>
        </Section>
      </div>

      {isAdmin ? (
        <>
          <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-muted">Company integrations (admins only)</h2>
          <div className="grid gap-5 xl:grid-cols-2">
            <Section
              title="Claude AI (company key)"
              status={<Status ok={!!companyClaude} label={companyClaude === "env" ? "Set in server settings" : undefined} />}
            >
              <p className="mb-3 text-sm text-muted">
                Pays for every agent who hasn&apos;t added their own key. Create it at console.anthropic.com → API keys, and set a monthly
                spend limit there.
              </p>
              <form action={saveCompanyIntegrations} className="space-y-3">
                <input type="hidden" name="section" value="claude" />
                <Field label="Company Claude API key" hint={company.anthropicApiKey ? "Saved. Paste a new one to replace it." : undefined}>
                  <Input name="anthropic_api_key" type="password" autoComplete="off" placeholder="sk-ant-…" />
                </Field>
                <div className="flex gap-2">
                  <button className={buttonClass("primary")}>Save company key</button>
                  {company.anthropicApiKey ? <button name="remove" value="1" className={buttonClass("ghost")}>Remove</button> : null}
                </div>
              </form>
            </Section>

            <Section
              title="Google service account"
              status={<Status ok={!!companyGoogle} label={companyGoogle === "env" ? "Set in server settings" : undefined} />}
            >
              <p className="mb-3 text-sm text-muted">
                The account agents share their sheets with. In Google Cloud: enable the Sheets API and Drive API, create a service account,
                then Keys → Add key → JSON, and paste the whole file here.
              </p>
              {account ? <p className="mb-3 text-xs text-muted">Current: <code className="text-brand">{account.email}</code></p> : null}
              <form action={saveCompanyIntegrations} className="space-y-3">
                <input type="hidden" name="section" value="google" />
                <Field label="JSON key file (or just the private key)">
                  <Textarea name="google_key" rows={5} placeholder='{"type": "service_account", ...}' />
                </Field>
                <Field label="Service account email" hint="Only needed if you pasted just the private key.">
                  <Input name="google_email" placeholder="get-qualified@project.iam.gserviceaccount.com" />
                </Field>
                <div className="flex gap-2">
                  <button className={buttonClass("primary")}>Save &amp; test</button>
                  {company.googleEmail ? <button name="remove" value="1" className={buttonClass("ghost")}>Remove</button> : null}
                </div>
              </form>
            </Section>

            <Section title="Webhook addresses" status={<Status ok={!!process.env.SENDBLUE_WEBHOOK_SECRET} label={process.env.SENDBLUE_WEBHOOK_SECRET ? "Ready" : "Missing server secret"} />}>
              <p className="mb-3 text-sm text-muted">Paste these into each service so replies, calls and bookings reach Get Qualified.</p>
              <div className="space-y-3">
                <CopyRow label="Sendblue → inbound message webhook (every Sendblue account)" value={`${appUrl}/api/webhooks/sendblue?token=${process.env.SENDBLUE_WEBHOOK_SECRET ?? "SET_SENDBLUE_WEBHOOK_SECRET"}`} />
                {full ? <CopyRow label="Twilio → TwiML App Voice URL (POST)" value={`${appUrl}/api/twilio/voice`} /> : null}
                <p className="text-xs text-muted">Google Drive change alerts register themselves when an agent connects a sheet.</p>
              </div>
            </Section>

            <Section title="Booking webhooks (Calendly / Cal.com)" status={<Status ok={!!process.env.BOOKING_WEBHOOK_SECRET} label="Optional" />}>
              <p className="mb-3 text-sm text-muted">One per agent. When a lead books, they&apos;re marked Booked and their texts stop.</p>
              <div className="space-y-3">
                {(agents ?? []).map((a) => (
                  <CopyRow
                    key={a.id}
                    label={a.full_name}
                    value={`${appUrl}/api/webhooks/booking?token=${process.env.BOOKING_WEBHOOK_SECRET ?? "SET_BOOKING_WEBHOOK_SECRET"}&agent=${a.id}`}
                  />
                ))}
              </div>
            </Section>
          </div>
        </>
      ) : null}
    </>
  );
}
