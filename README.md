# Agent Accelerator

Lead management system for Veterans/Widows final expense leads. Admins import
and assign leads; agents work their own dedicated pool and never see the
shared pool or each other's leads.

## Stack

- Next.js 16 (App Router) + TypeScript
- PostgreSQL via Supabase, accessed through Prisma 7 with the `pg` driver adapter
- NextAuth (credentials login, JWT sessions, role-based route guards)
- Tailwind CSS, theme matched to Tier 1's script tool (black background, copper/teal/green/gold/red palette, Barlow + Barlow Condensed)
- Deployed on Vercel; weekly auto-assignment runs via Vercel Cron

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the values (see below).

3. Run migrations and seed the first admin account:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. Start the dev server:

   ```bash
   npm run dev
   ```

## Environment variables

See `.env.example`. Summary:

- `DATABASE_URL` — Supabase pooled connection (port 6543, `pgbouncer=true`). Used by the app at runtime.
- `DIRECT_URL` — Supabase direct connection (port 5432). Used by Prisma Migrate/CLI.
- `AUTH_SECRET` — NextAuth session secret (`openssl rand -base64 32`).
- `NEXTAUTH_URL` — base URL of the app (`http://localhost:3000` locally).
- `CRON_SECRET` — shared secret Vercel Cron sends as a bearer token to protect `/api/cron/vault-revert` and `/api/cron/recycle-leads`.
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` — used once by `npm run db:seed` to create the first admin.
- `RESEND_API_KEY` / `RESEND_FROM_EMAIL` — sends the agent invite email (see below).
- `APP_ENCRYPTION_KEY` — AES-256-GCM key (base64, 32 bytes — generate with `openssl rand -base64 32`) for Outbound Suite's encrypted secrets (Sendblue credentials, the Google service account key). Required before any agent can save a Sendblue/Google credential on the Manage page.
- `ANTHROPIC_API_KEY` — used by Outbound Suite's AI reply/booking pipeline (`lib/outbound/ai/`). Required only once an agent turns on "Let the AI reply" — nothing else in the app calls the Anthropic API (the existing "Ask A.T.L.A.S." assistant is a separate Gemini integration, `GEMINI_API_KEY`).
- `GOOGLE_SERVICE_ACCOUNT_EMAIL` / `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` — optional fallback for the Google Sheets service account if you'd rather set it via env vars than through the Manage page's own (admin-only, encrypted) field.

## Supabase setup

1. Create a Supabase project.
2. In Project Settings → Database, copy the "Connection pooling" string (port 6543) into `DATABASE_URL`, and the direct connection string (port 5432) into `DIRECT_URL`.
3. Run `npm run db:migrate` locally once against `DIRECT_URL` to create the schema, or `npm run db:deploy` for a non-interactive apply (used in CI/deploy).

## Deploying to Vercel

1. Import the repo into Vercel.
2. Set all variables from `.env.example` in the Vercel project's Environment Variables.
3. Vercel automatically sends `CRON_SECRET` as a bearer token to cron-triggered requests when the env var is set, matching the check in the cron routes.
4. `vercel.json` schedules the vault-revert and lead-recycle jobs — adjust the cron expressions if your agents are not on US Eastern time.
5. Run `npm run db:deploy` (via a one-off build step or manually) before the first deploy so the schema exists, then `npm run db:seed` once to create the initial admin.

## Agent invites

Admins create agents by name + email only (no password). This sends an email via Resend
with a one-time link to `/invite/[token]` where the agent sets their own password and is
signed in. Invite tokens are stored as a SHA-256 hash and expire after 7 days; the admin's
Agents page shows "Invited (pending)" until accepted and can resend the invite at any time.
`RESEND_FROM_EMAIL` must be a verified sender/domain in your Resend account.

## Training

Admins build a course under `/admin/training`: modules containing video lessons (YouTube,
Vimeo, or Loom links are auto-embedded; anything else falls back to an "Open Video" link),
reorderable with the up/down controls. Agents work through it at `/agent/training` with a
per-module progress bar, mark lessons complete, and move lesson-to-lesson with Next/Prev or
the arrow keys, the same pattern used for lead navigation.

## How leads reach an agent

Leads no longer get auto-assigned. The Vault (`/agent/vault`) is the primary intake: every
agent with vault access can browse and call any vault lead. Marking one `Appointment Booked`
or `Sold` claims it into that agent's own "My Leads" and removes it from the shared pool;
marking it `Contacted`, `No Answer`, or `Not Interested` leaves it shared but writes a
`ContactLogEntry` (who touched it, when, and with what outcome), visible to every agent
viewing that lead, so people aren't spam-calling someone who was already worked.

- **Manual admin assignment** (`/admin/leads/assign`, `lib/assignment.ts`): still available for occasional direct hand-offs — filter the shared pool by state, then either check off specific leads or use "Quick Assign" to grab the oldest N unassigned leads in a state for a given agent. CSV import can also send leads straight to a specific agent instead of the vault.
- **Status lifecycle**: `New → Contacted / No Answer / Not Interested` stay in the active pool and are reworkable. `Appointment Booking` claims a vault lead but is still reworkable. `Sold` is the only terminal status — it archives the lead and locks it from further agent edits.

## Outbound Suite

A self-contained SMS lead-texting system, reached via the Home/Outbound Suite
toggle at the top of the sidebar. Lives almost entirely under `lib/outbound/`,
`app/api/agent/outbound/`, `app/api/webhooks/{sendblue,google-drive}/`, and
`app/(portal)/outbound/`.

**Setup, per agent** — all on the Outbound Suite → Manage page:

1. Enter a Sendblue number + API key/secret (encrypted at rest; see
   `APP_ENCRYPTION_KEY` above). Paste the page's own webhook URL into
   Sendblue's dashboard so replies and delivery updates reach this app.
2. To connect a live Google Sheet: an admin pastes the shared service
   account's JSON key once (agency-wide), then each agent enters their own
   Sheet ID + tab and maps columns. "Save & Sync Now" does the first pull;
   after that, a Drive push-notification webhook keeps it live, with a
   15-minute poll (`/api/cron/outbound-sync`) as the fallback.
3. To text a static list instead, upload a CSV or pull in existing CRM leads
   from the Manage page, then build a campaign (Outbound Suite → Campaigns)
   targeting that list and hit Start (now or scheduled).
4. Turn on AI replies/booking per-agent from the AI Agent page — this is
   where `ANTHROPIC_API_KEY` is actually used.

**Sending** runs off two cron entries in `vercel.json`
(`/api/cron/outbound-send` every minute, `/api/cron/outbound-sync` every 15
minutes) — nothing sends without the dispatch cron running, including in
local dev (hit the route manually with the `CRON_SECRET` bearer token, or
wait for `vercel dev` to run crons itself).

**Compliance guardrails baked into the engine, not configurable per agent:**
messages never go out before 8am or after 9pm in the *recipient's* own local
time (derived from their state), regardless of a campaign's own hours; a
reply to "STOP"/"UNSUBSCRIBE"/"CANCEL"/"END"/"QUIT" (exact match, same as
carriers enforce it) immediately and permanently stops that contact on every
number, agency-wide; the AI only ever proposes appointment times it already
checked against the agent's real calendar, and only books after the lead
explicitly confirms a reconfirmation message.

**Tests**: `npm test` runs the Vitest suite — pure-function unit tests for
phone normalization, consent/opt-out detection, column-mapping/ingestion,
template rendering, and the legal-send-window math. These don't need a
database.

**Demo data**: `npm run db:seed:outbound-demo` (after `npm run db:seed`)
seeds a demo agent with a `Demo Leads` list (5 fake contacts on
reserved-for-fiction 555-01XX numbers) and a draft List campaign, so the
Outbound Leads/Campaigns pages aren't empty in a fresh environment. It does
not seed a live Google Sheet — there's no demo Google service account to
connect one to.

## Project structure

```
app/admin/              Admin dashboard, lead import, assignment, agent management
app/agent/              Agent dashboard and lead detail/notes
app/(portal)/outbound/  Outbound Suite pages (Overview, Inbox, Leads, Campaigns, AI Agent, Manage)
app/api/                Route handlers (admin, agent, notifications, cron, auth)
app/api/agent/outbound/ Outbound Suite's own API routes
app/api/webhooks/       Inbound webhooks (GroupMe, Sendblue, Google Drive, base44)
components/             UI primitives + admin/agent-specific components
components/portal/outbound/  Outbound Suite's client components
lib/                    Prisma client, auth config, assignment + CSV import logic
lib/outbound/           Outbound Suite's own logic (telephony, Sheets, AI, sending engine)
prisma/                 Schema, migrations, seed scripts
```
