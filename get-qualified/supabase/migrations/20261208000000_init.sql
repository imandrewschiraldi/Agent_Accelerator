-- Get Qualified: initial schema.
-- Tenancy: an organization (the brokerage) has many agents. Every agent-owned
-- row carries org_id + agent_id. RLS lets an agent see their own rows and an
-- org admin see every row in their org. Background jobs (cron, webhooks) use
-- the service-role key, which bypasses RLS.

create extension if not exists pgcrypto;

-- ───────────────────────── organizations & agents ─────────────────────────

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'America/New_York',
  -- Local time the daily sheet sync + morning send runs (HH:MM, 24h).
  sync_time text not null default '10:30',
  sync_weekdays_only boolean not null default true,
  -- When true, rows whose consent column is blank/"no" are never texted, and
  -- a sheet with no consent column mapped is synced but not texted.
  require_consent boolean not null default true,
  -- Texts only go out between these local hours in the contact's state.
  quiet_hours_start int not null default 20,
  quiet_hours_end int not null default 8,
  created_at timestamptz not null default now()
);

create type public.agent_role as enum ('admin', 'agent');

create table public.agents (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.agent_role not null default 'agent',
  active boolean not null default true,

  -- Lead source
  google_sheet_id text,
  google_sheet_tab text,
  sheet_title text,
  sheet_can_edit boolean not null default false,
  sheet_connected_at timestamptz,
  -- Google Drive push-notification channel (files.watch), renewed daily.
  drive_channel_id text,
  drive_resource_id text,
  drive_channel_token text,
  drive_channel_expires_at timestamptz,
  -- { business_name: "Company", owner_name: "Owner", phone_1: "Phone", ... }
  sheet_column_map jsonb,

  -- Messaging / calling (secrets live in agent_secrets, never here)
  sendblue_phone_number text,
  twilio_account_sid text,
  twilio_api_key_sid text,
  twilio_twiml_app_sid text,

  -- AI agent studio
  ai_system_prompt text not null default '',
  ai_qualifying_rules text not null default '',
  booking_link text,
  ai_auto_reply_enabled boolean not null default false,

  -- Send pacing
  daily_send_cap int not null default 150,
  send_interval_min_sec int not null default 30,
  send_interval_max_sec int not null default 60,

  created_at timestamptz not null default now()
);
create index on public.agents (org_id);

-- Encrypted provider credentials. No RLS policies => only the service role
-- can read or write them. Values are AES-256-GCM ciphertext (lib/crypto.ts).
create table public.agent_secrets (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  sendblue_api_key text,
  sendblue_api_secret text,
  twilio_auth_token text,
  twilio_api_key_secret text,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── contacts ─────────────────────────

create type public.sentiment_tag as enum ('new', 'positive', 'interested', 'neutral', 'negative', 'booked');
create type public.texting_status as enum ('untexted', 'queued', 'texted', 'replied', 'opted_out', 'skipped');

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  business_name text not null default '',
  owner_name text not null default '',
  monthly_revenue numeric,
  time_in_business text,
  state text,
  notes text,
  underwriting_notes text not null default '',
  -- Every other column from the sheet row, so the AI can use it.
  extra jsonb not null default '{}',
  consent boolean,
  sentiment_tag public.sentiment_tag not null default 'new',
  texting_status public.texting_status not null default 'untexted',
  skip_reason text,
  is_texted boolean not null default false,
  ai_paused boolean not null default false,
  source text not null default 'google_sheet',
  sheet_row_hash text not null,
  sheet_data_hash text,
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, sheet_row_hash)
);
create index on public.contacts (agent_id, sentiment_tag);
create index on public.contacts (agent_id, texting_status);
create index on public.contacts (org_id);

create type public.phone_status as enum ('active', 'replied', 'cancelled', 'opted_out', 'invalid');

create table public.contact_phones (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  phone_e164 text not null,
  priority int not null check (priority between 1 and 3),
  status public.phone_status not null default 'active',
  unique (contact_id, phone_e164)
);
create index on public.contact_phones (phone_e164);

-- Agency-wide do-not-text list. A number here is never texted or dialed again
-- by anyone in the org.
create table public.opt_outs (
  org_id uuid not null references public.organizations (id) on delete cascade,
  phone_e164 text not null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (org_id, phone_e164)
);

-- ───────────────────────── communications ─────────────────────────

create type public.comm_type as enum ('sms', 'call');
create type public.comm_direction as enum ('inbound', 'outbound');

create table public.communications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  phone_id uuid references public.contact_phones (id) on delete set null,
  type public.comm_type not null,
  direction public.comm_direction not null,
  body_or_transcript text,
  duration_sec int,
  status text,
  -- Sendblue message_handle or Twilio CallSid; makes webhooks idempotent.
  provider_id text unique,
  recording_url text,
  ai_generated boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);
create index on public.communications (contact_id, created_at);
create index on public.communications (agent_id, created_at);

-- ───────────────────────── campaigns & send queue ─────────────────────────

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  -- New sheet rows are enrolled into the agent's morning campaign.
  is_morning_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index campaigns_one_morning_default on public.campaigns (agent_id) where is_morning_default;

create table public.campaign_steps (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  step_order int not null,
  -- Business days after enrollment this step sends (0 = the morning of the sync).
  day_offset int not null default 0,
  -- Which of the contact's numbers to text (1-3). Falls back to the next
  -- available number if that one is missing.
  phone_priority int not null default 1 check (phone_priority between 1 and 3),
  -- Either a literal template with {{owner_first_name}}-style placeholders,
  -- or (use_ai) instructions Claude follows to write a personal message.
  message_template text not null,
  use_ai boolean not null default true,
  unique (campaign_id, step_order)
);

create type public.enrollment_status as enum ('active', 'completed', 'stopped');

create table public.campaign_enrollments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  current_step int not null default 0,
  status public.enrollment_status not null default 'active',
  stop_reason text,
  enrolled_at timestamptz not null default now(),
  unique (campaign_id, contact_id)
);

create type public.queue_status as enum ('pending', 'sending', 'sent', 'cancelled', 'failed', 'skipped');

create table public.outbound_queue (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  phone_id uuid references public.contact_phones (id) on delete cascade,
  enrollment_id uuid references public.campaign_enrollments (id) on delete cascade,
  step_id uuid references public.campaign_steps (id) on delete set null,
  scheduled_for timestamptz not null,
  status public.queue_status not null default 'pending',
  body text,
  error text,
  communication_id uuid references public.communications (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.outbound_queue (status, scheduled_for);
create index on public.outbound_queue (contact_id, status);

-- ───────────────────────── sync runs ─────────────────────────

create type public.sync_status as enum ('running', 'complete', 'failed');

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  -- poll = morning import, blast = 10:30 import + queue, push = Drive change alert
  trigger text not null check (trigger in ('blast', 'poll', 'manual', 'upload', 'push', 'edit')),
  status public.sync_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows_seen int not null default 0,
  rows_new int not null default 0,
  rows_updated int not null default 0,
  rows_skipped int not null default 0,
  texts_queued int not null default 0,
  sheet_modified_at timestamptz,
  error text
);
create index on public.sync_runs (agent_id, started_at desc);

-- ───────────────────────── funded advances ─────────────────────────

create type public.payment_frequency as enum ('daily', 'weekly');
create type public.advance_status as enum ('active', 'paid_off', 'defaulted');

create table public.funded_advances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  funder_name text,
  funded_amount numeric not null,
  factor_rate numeric not null,
  payback_amount numeric not null,
  payment_frequency public.payment_frequency not null default 'daily',
  payment_amount numeric not null,
  remaining_balance numeric not null,
  funded_date date not null,
  next_payment_date date,
  status public.advance_status not null default 'active',
  -- Text the merchant a short confirmation when a payment is recorded.
  notify_merchant_payments boolean not null default false,
  milestone_50_at timestamptz,
  renewal_alert_sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.funded_advances (agent_id);

create table public.advance_payments (
  id uuid primary key default gen_random_uuid(),
  advance_id uuid not null references public.funded_advances (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  amount numeric not null,
  paid_on date not null default current_date,
  created_at timestamptz not null default now()
);

-- In-app alerts for agents (renewal eligibility, needs-human replies, etc).
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  kind text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.alerts (agent_id, read_at);

-- ───────────────────────── RLS ─────────────────────────

create or replace function public.current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.agents where id = auth.uid()
$$;

create or replace function public.is_org_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agents where id = auth.uid() and role = 'admin' and active)
$$;

alter table public.organizations enable row level security;
alter table public.agents enable row level security;
alter table public.agent_secrets enable row level security;
alter table public.contacts enable row level security;
alter table public.contact_phones enable row level security;
alter table public.opt_outs enable row level security;
alter table public.communications enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_steps enable row level security;
alter table public.campaign_enrollments enable row level security;
alter table public.outbound_queue enable row level security;
alter table public.sync_runs enable row level security;
alter table public.funded_advances enable row level security;
alter table public.advance_payments enable row level security;
alter table public.alerts enable row level security;

create policy org_read on public.organizations for select using (id = public.current_org_id());
create policy org_admin_update on public.organizations for update using (id = public.current_org_id() and public.is_org_admin());

create policy agents_read on public.agents for select using (org_id = public.current_org_id());
create policy agents_self_update on public.agents for update using (id = auth.uid());
create policy agents_admin_update on public.agents for update using (org_id = public.current_org_id() and public.is_org_admin());

-- Agent-owned tables: own rows, or any row in the org for admins.
do $$
declare t text;
begin
  foreach t in array array['contacts','contact_phones','communications','campaigns','campaign_enrollments',
                           'outbound_queue','sync_runs','funded_advances','advance_payments','alerts']
  loop
    execute format($f$
      create policy %1$s_rw on public.%1$s for all
      using (agent_id = auth.uid() or (org_id = public.current_org_id() and public.is_org_admin()))
      with check (agent_id = auth.uid() or (org_id = public.current_org_id() and public.is_org_admin()))
    $f$, t);
  end loop;
end $$;

create policy campaign_steps_rw on public.campaign_steps for all
  using (exists (select 1 from public.campaigns c where c.id = campaign_id
                 and (c.agent_id = auth.uid() or (c.org_id = public.current_org_id() and public.is_org_admin()))))
  with check (exists (select 1 from public.campaigns c where c.id = campaign_id
                 and (c.agent_id = auth.uid() or (c.org_id = public.current_org_id() and public.is_org_admin()))));

create policy opt_outs_read on public.opt_outs for select using (org_id = public.current_org_id());
create policy opt_outs_insert on public.opt_outs for insert with check (org_id = public.current_org_id());
