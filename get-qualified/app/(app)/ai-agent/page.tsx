import { requireAgent } from "@/lib/session";
import { saveAiStudio } from "@/lib/actions";
import { Card, Field, Flash, Input, PageHeader, Textarea, buttonClass } from "@/components/ui";
import { Sandbox } from "@/components/Sandbox";

export default async function AiAgentPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { agent } = await requireAgent();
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
      </div>
    </>
  );
}
