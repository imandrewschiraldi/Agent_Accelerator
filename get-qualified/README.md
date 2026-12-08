# Get Qualified

Texting, calling and deal tracking for MCA / business-funding brokers. Each agent connects a Google
Sheet of leads; every weekday morning the platform imports new rows and, at the blast time
(default 10:30 AM Eastern), texts every consented, un-texted lead from the agent's Sendblue line.
Claude writes the texts, sorts replies, and can answer them. Agents call leads from the browser
from the same number through Twilio.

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

**Outbound Suite** is the texting platform: Overview, Inbox (AI summary, Mark as, call, Opt them out), Outbound Leads (the live Google Sheet grid), Campaigns, AI Agent and Manage.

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
   - **Google service account**: in Google Cloud enable the Sheets API and Drive API, create a service
     account, add a JSON key and paste the whole file. It's tested on save.
   - **Webhook addresses**: copy the Sendblue inbound webhook into every Sendblue account, and the
     Twilio Voice URL into the TwiML App. Per-agent Calendly / Cal.com booking webhooks are listed too.
5. **Integrations → Your integrations (each agent)**: share their sheet with the service account email
   and paste the link, enter their Sendblue number and keys, optionally their Twilio details (the
   Sendblue number must be a verified Outgoing Caller ID in Twilio) and optionally their own Claude key.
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

## Notes

- Sendblue and Twilio credentials are AES-256-GCM encrypted in `agent_secrets`, which has no RLS
  policies (service role only).
- The Lead Data grid reads the sheet live (refreshes every 30 s). Cell edits are written to Google
  Sheets when the sheet is shared as Editor, then re-imported.
- Google Drive push channels last about a day; the cron renews them. Polling still covers sheets
  if push setup fails (e.g. `APP_URL` isn't https).
