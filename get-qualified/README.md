# Get Qualified

Texting, calling and deal tracking for MCA / business-funding brokers. Each agent connects a Google
Sheet of leads; every weekday morning the platform imports new rows and, at the blast time
(default 10:30 AM Eastern), texts every consented, un-texted lead from the agent's Sendblue line.
Claude writes the texts, sorts replies, and can answer them. On the full platform, agents also
call leads from the browser from the same number through Twilio.

## Stack

- Next.js 16 (App Router, `proxy.ts`), TypeScript, Tailwind CSS 4
- Supabase: Postgres, Auth (email + password), row-level security
- Anthropic API: `claude-sonnet-5-5` writes texts and replies, `claude-haiku-5-5` labels replies
- Sendblue (iMessage/SMS), Twilio Voice JS SDK (browser calls), Google Sheets + Drive APIs
- Vercel (one cron, every minute: `/api/cron/tick`)

## Two suites

The sidebar has a **Home | Outbound Suite** switch.

**Home** is the CRM that replaces Salesforce:

| Page | What it does |
| --- | --- |
| Dashboard | Texts sent, reply rate, statements collected, offers out, funded volume, commission; agent leaderboard with commission splits (admins see the whole team). |
| Pipeline | Kanban (drag between stages) or table: New Lead → Contacted → Statements Requested → Submitted to Lenders → Offer Received → Contract Out → Funded → Dead/DQ. Cards show amount, estimated commission and last activity. |
| Contacts → record | Activity timeline (texts, calls, stage changes, documents, tasks), underwriting fields, document vault (Bank Statements, Signed App, Voided Check, Driver License, Contract), lender submissions with **Mark as Winning Offer** (creates the Funded Advance and moves the deal to Funded), tasks. |
| My Tasks | Overdue / today / upcoming callbacks, with desktop notifications when one comes due. |
| Calendar | Month view of appointments and task due dates. |
| Funded Advances | Payback tracking, payments, 50% renewal alerts. |

Interested or booked replies open a deal at **Contacted** automatically.

**Outbound Suite** is the texting platform:

| Page | What it does |
| --- | --- |
| Overview / Inbox | Reply stats; conversations with the AI summary, Mark as and Opt them out. |
| Outbound Leads | The connected Google Sheet, live (edits write back). Tabs: All, Interested, Booked, Replied, No reply yet, Not texted. |
| Campaigns | Today (sent, first texts and follow-ups to go, what's left of the daily limit), scheduled sends for the next 7 days, deliverability this week, and a row per campaign: reached, follow-ups, replies, interested, booked. |
| Campaign builder | Name; whether it texts new leads from the sheet; first text (template, exact text with fill-ins and a live preview, or AI-written) with up to 3 extra A/B versions; follow-ups (wait N business days, then text Phone 1/2/3); sending hours and days in the lead's time zone; start later; daily limit and spacing for the line; AI replies on/off. |
| AI Agent / Manage | The AI's playbook and test chat; column mapping, imports. |

### Plans: Outbound Suite, then the full platform

Every company starts on the **Outbound Suite**: live Google Sheet sync, AI texting to every new lead
(the Phone 1 → 2 → 3 waterfall), AI auto-replies, custom campaigns and the inbox, all through Sendblue.
No Twilio account is needed.

The **full platform** (the paid upgrade) adds the Home CRM and calling. Until a company has it:

- Home pages show a lock in the sidebar and an upgrade screen; Home actions, document uploads and
  task notifications are refused, and the inbox has no "Open record" link.
- Calling is off: no dialer in the inbox, no Twilio section or Voice URL on Integrations, and the
  Twilio token and voice routes refuse calls.
- On **AI Agent → Automations** only "Book calls in the chat" is shown. Statement reading and call
  summaries don't run (no Claude cost). Deals, stages and tasks are still recorded quietly from
  replies, and texted files are still saved, so the CRM is filled in on day one of the upgrade.

Only the platform owner can unlock a company. `org_plans` has row-level security with a read policy
and no write policy, so no one signed in to the app, company admins included, can change it. In the
Supabase SQL editor:

```sql
-- find the company
select id, name from organizations;
-- unlock the full platform (set full_platform = false to lock again)
insert into org_plans (org_id, full_platform, note) values ('<org id>', true, 'Paid $5,000')
on conflict (org_id) do update set full_platform = excluded.full_platform, note = excluded.note, updated_at = now();
```

Unlock your own company the same way after setup. Once a company is unlocked, set up Twilio for it
(steps 4–5 below).

## AI automations

Set per agent on **AI Agent → Automations**. Each is on by default except booking.

| Automation | What it does | Safety rules |
| --- | --- | --- |
| Fill in fields from texts | Revenue, amount, time in business, use of funds, credit score and positions the lead mentions go into the contact and deal. | Only empty fields. Marked "AI filled, check it" on Underwriting until a person saves the form. |
| Move stages | Reply → Contacted; agrees to send statements → Statements Requested; statements arrive → Statements Requested. | Forward only, never past Statements Requested. Logged in stage history. |
| Callback tasks | "Call me Thursday after 2" becomes a task at that time in the lead's time zone. | Next 90 days only; no duplicate within 30 minutes. |
| Read bank statements | PDFs and photos in Bank Statements or Other are read by Claude: deposits, average daily balance, NSFs, existing funders, warning flags. Fills the underwriting numbers and alerts you. | Shown per file in the vault. Always verify before submitting to lenders. |
| Statements by text | Files a lead texts (iMessage/MMS) are saved to their document vault and then read. | Always on. |
| Book calls in the chat | Offers open times from the agent's Google Calendar and books the one the lead picks, instead of sending the booking link. Then pauses the AI, tags Booked, stops the drip and alerts you. | Rechecks the calendar before booking; falls back to the link if the calendar fails. |
| Call summaries | When a Sendblue call log arrives with a transcript, it is summarized with next steps; facts, stage and callback are applied as above. We don't transcribe calls ourselves (no Twilio transcription). | Calls under 8 words are skipped. |

**Calendar setup (per agent):** the company's Google service account needs the **Google Calendar API**
enabled in Google Cloud. The agent shares their calendar with the service account email ("Make changes
to events"), enters the calendar ID (usually their Gmail address) and turns booking on. It's tested on save.


## How the day runs

| Time (org time zone) | What happens |
| --- | --- |
| 9:30–10:30, every 15 min | Import new sheet rows (no texts). Drive push alerts and **Sync now** also import. |
| 10:30 (`sync_time`) | Import once more, then queue every consented **Un-texted** lead into the agent's morning campaign, spaced `send_interval` seconds apart. |
| Every minute | Send due texts: one per agent line per minute, only 8 AM–8 PM in the lead's own time zone, up to the daily cap. |
| Day 2, Day 4… | Later campaign steps text Phone 2, Phone 3 (the "waterfall"). |
| Any reply | Stops the lead's sequence on every number. Haiku tags it Positive / Interested / Neutral / Negative / Booked. |
| Stop / negative reply | Number goes on the agency-wide opt-out list; one confirmation text is sent for explicit stop requests. |

## Setup

1. **Supabase**: create a project and run `supabase/migrations/*.sql` (SQL editor or `supabase db push`).
2. **First admin**: create a user in Supabase Auth, then in SQL:
   ```sql
   insert into organizations (name) values ('Your Agency') returning id;
   insert into agents (id, org_id, full_name, email, role)
   values ('<auth user id>', '<org id>', 'Your Name', 'you@agency.com', 'admin');
   ```
   After that, admins add agents from **Admin**.
3. **Env vars**: copy `.env.example` to `.env.local` (and into Vercel). Generate `APP_ENCRYPTION_KEY`
   with `openssl rand -base64 32`. The Claude key and Google service account can be left blank here
   and entered on the **Integrations** page instead (values there win; env vars are the fallback).
4. **Integrations → Company (admin)**:
   - **Claude AI company key** from console.anthropic.com (pays for agents without their own key).
   - **Google service account**: in Google Cloud enable the Sheets API, Drive API and (for booking)
     Calendar API, create a service
     account, add a JSON key and paste the whole file. It's tested on save.
   - **Webhook addresses**: copy the Sendblue inbound webhook into every Sendblue account, and the
     Twilio Voice URL into the TwiML App (full platform only). Per-agent Calendly / Cal.com booking webhooks are listed too.
5. **Integrations → Your integrations (each agent)**: share their sheet with the service account email
   and paste the link, enter their Sendblue number and keys, optionally their Twilio details (full
   platform only; the Sendblue number must be a verified Outgoing Caller ID in Twilio) and optionally their own Claude key.
6. **Manage** (each agent): check the column mapping, import files, set send pacing.
7. Each agent creates a campaign on **Campaigns** (it starts as their morning campaign with a
   Day 1 / Day 2 / Day 4 waterfall).

```bash
npm install
npm run dev
```

## Compliance guardrails (built in)

These are on regardless of AI settings. They reduce risk; they are not legal advice. Have counsel
review how consent is collected for bought leads.

- With **require consent** on (default), only rows with a value in the sheet's consent column are texted.
- Opt-outs (any wording, detected by rules and by the AI) block the number for the whole agency,
  for texts and calls.
- Texts only go out 8 AM–8 PM in the lead's state's time zone (configurable in Admin).
- The AI never promises approval, amounts or rates, and admits it is an assistant if sincerely asked.

## Sendblue: live loop and building with Claude Code

**Live loop (the app).** Sendblue posts every inbound text and every delivery update to
`/api/webhooks/sendblue?token=…` (checked in constant time against `SENDBLUE_WEBHOOK_SECRET`). The
route answers 200 at once and does the work afterwards:

- **No double processing:** each message is stored under Sendblue's `message_handle`, which is unique
  in the database, so a redelivered webhook is ignored.
- **No double replies:** just before the AI answers, it checks that this is still the lead's newest
  text, that nobody has texted them since, and that the number isn't opted out. If a lead sends three
  texts in a row, they get one reply, written with all three in view.
- **Opt-outs everywhere:** stop words and negative replies opt the number out company-wide, and so does
  Sendblue's own `opted_out` flag on inbound messages and delivery updates. Every path that sends (the
  campaign queue, AI replies, manual inbox texts, payment notices) checks the opt-out list first; the only exception is the one
  confirmation sent after an explicit stop request.
- **Texting hours:** campaign texts only go out in the campaign's hours and days, inside the company's
  legal window, in each lead's own time zone. AI replies answer a text the lead just sent.

**Building with Claude Code (optional).** Sendblue's official MCP server (`sendblue-mcp`, from
Sendblue's own repository) lets Claude Code read live threads, check delivery statuses, run number
lookups and inspect webhooks while you build. Add it read-only, so Claude Code can look but can't text
anyone outside the app's opt-out and hours checks. Put the keys in your shell environment, not in a file:

```bash
claude mcp add sendblue --scope user --env SENDBLUE_API_API_KEY="$SENDBLUE_API_API_KEY" --env SENDBLUE_API_API_SECRET="$SENDBLUE_API_API_SECRET" -- npx -y sendblue-mcp@2.1.0 --client=claude-code --operation=read
```

Read-only gives these tools: list and retrieve messages, message status, number lookups, contacts,
and webhook settings. To fire test texts, send them from the app's inbox to your own number instead,
so they're logged and go through the same guards. If you ever enable the write tools
(drop `--operation=read`), only text numbers you own: the MCP talks to Sendblue directly and does not
see this app's opt-out list or texting hours.

## Notes

- Sendblue and Twilio credentials are AES-256-GCM encrypted in `agent_secrets`, which has no RLS
  policies (service role only).
- The Lead Data grid reads the sheet live (refreshes every 30 s). Cell edits are written to Google
  Sheets when the sheet is shared as Editor, then re-imported.
- Google Drive push channels last about a day; the cron renews them. Polling still covers sheets
  if push setup fails (e.g. `APP_URL` isn't https).
