import { requireAgent } from "@/lib/session";
import { saveAiStudio, saveAutomations } from "@/lib/actions";
import { googleServiceAccount } from "@/lib/integrations";
import { fullPlatform } from "@/lib/plan";
import { Card, Field, Flash, Input, PageHeader, Textarea, buttonClass } from "@/components/ui";
import { Sandbox } from "@/components/Sandbox";

export default async function AiAgentPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { agent, org } = await requireAgent();
  const serviceEmail = (await googleServiceAccount(org.id).catch(() => null))?.email ?? null;
  const full = await fullPlatform(org.id);
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="AI Agent" subtitle="How the AI writes your texts and answers replies. Try changes in the test chat before saving." />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Agent settings">
          <form id="ai-form" action={saveAiStudio} className="space-y-4">
            <Field label="System prompt" hint="Your voice, what you offer, and anything the AI should always or never say.">
              <Textarea
                name="ai_system_prompt"
                rows={9}
                defaultValue={agent.ai_system_prompt}
                placeholder="You're texting for Alex at Summit Funding. We help small businesses get working capital in 24-48 hours. Keep it casual and short, like a real person texting…"
              />
            </Field>
            <Field label="Qualifying rules" hint="The AI asks for what's missing and offers your booking link once a lead fits.">
              <Textarea
                name="ai_qualifying_rules"
                rows={4}
                defaultValue={agent.ai_qualifying_rules}
                placeholder={"Minimum $15k/month in revenue\n6+ months in business\nNo open bankruptcies"}
              />
            </Field>
            <Field label="Booking link">
              <Input name="booking_link" type="url" defaultValue={agent.booking_link ?? ""} placeholder="https://calendly.com/you/15min" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="ai_auto_reply_enabled" defaultChecked={agent.ai_auto_reply_enabled} className="h-4 w-4 accent-mint" />
              Auto-reply to Positive, Interested and Neutral replies
            </label>
            <p className="text-xs text-muted">
              Always on, whatever the setting: stop requests and negative replies opt the number out agency-wide, and
              anything the AI shouldn&apos;t handle pauses the AI on that lead and alerts you.
            </p>
            <button className={buttonClass("primary")}>Save</button>
          </form>
        </Card>
        <Sandbox formId="ai-form" />
        <Card title="Automations" className="xl:col-span-2">
          <form action={saveAutomations} className="grid gap-6 lg:grid-cols-2">
            {full ? (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                What the AI updates on its own. It only fills fields that are empty, only moves deals forward (never past
                Statements Requested), and marks everything it touches with &quot;AI&quot; so you can check it.
              </p>
              {(
                [
                  ["ai_fill_fields", agent.ai_fill_fields, "Fill in fields from texts", "Revenue, amount, time in business, use of funds, credit and positions the lead mentions."],
                  ["ai_move_stages", agent.ai_move_stages, "Move stages automatically", "Contacted when they reply; Statements Requested when they agree to send them."],
                  ["ai_create_tasks", agent.ai_create_tasks, "Callback tasks from texts", "\u201cCall me Thursday after 2\u201d becomes a task at that time."],
                  ["ai_read_statements", agent.ai_read_statements, "Read bank statements", "Averages deposits and daily balance, counts NSFs and existing funders from uploaded or texted statements."],
                  ["ai_call_summaries", agent.ai_call_summaries, "Call summaries", "When Sendblue sends a call transcript, writes a summary and next steps. Calls aren\u2019t transcribed otherwise."],
                ] as const
              ).map(([name, on, label, hint]) => (
                <label key={name} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name={name} defaultChecked={on} className="mt-0.5 h-4 w-4 accent-mint" />
                  <span>
                    <span className="font-medium">{label}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </label>
              ))}
              <p className="text-xs text-muted">
                Texted files are always saved to the lead&apos;s document vault.
              </p>
            </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-dashed border-line p-4 text-sm text-muted">
                <div className="font-medium text-brand">🔒 CRM automations come with the full platform</div>
                <p className="text-xs">
                  Filling in deal fields, moving pipeline stages, callback tasks, reading bank statements and call
                  summaries work inside the Home CRM. Texted files are still saved for when you upgrade.
                </p>
                {/* Keep the saved switches as they are. */}
                {(["ai_fill_fields", "ai_move_stages", "ai_create_tasks", "ai_read_statements", "ai_call_summaries"] as const).map((k) =>
                  agent[k] ? <input key={k} type="hidden" name={k} value="on" /> : null,
                )}
              </div>
            )}
            <div className="space-y-4">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="ai_books_calls" defaultChecked={agent.ai_books_calls} className="mt-0.5 h-4 w-4 accent-mint" />
                <span>
                  <span className="font-medium">Book calls in the chat</span>
                  <span className="block text-xs text-muted">
                    The AI offers open times from your Google Calendar and books the one the lead picks, instead of sending
                    your booking link. The AI then pauses on that lead and you get an alert.
                  </span>
                </span>
              </label>
              <Field
                label="Google Calendar ID"
                hint={
                  serviceEmail ? (
                    <>
                      Usually your Gmail address. In Google Calendar, share the calendar with <b>{serviceEmail}</b> and pick
                      &quot;Make changes to events&quot;.
                    </>
                  ) : (
                    "An admin needs to add the Google service account on the Integrations page first."
                  )
                }
              >
                <Input name="google_calendar_id" defaultValue={agent.google_calendar_id ?? ""} placeholder="you@gmail.com" />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Call length (min)">
                  <Input name="meeting_minutes" type="number" min={10} max={120} step={5} defaultValue={agent.meeting_minutes} />
                </Field>
                <Field label="Earliest">
                  <Input name="booking_day_start" type="time" defaultValue={agent.booking_day_start} />
                </Field>
                <Field label="Latest">
                  <Input name="booking_day_end" type="time" defaultValue={agent.booking_day_end} />
                </Field>
              </div>
              <p className="text-xs text-muted">Hours are in your company&apos;s time zone ({org.timezone}). Leads see times in theirs.</p>
              <button className={buttonClass("primary")}>Save automations</button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
