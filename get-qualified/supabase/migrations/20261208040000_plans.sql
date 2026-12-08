-- Plans. Every company starts on the Outbound Suite: Google Sheet sync, AI
-- texting through Sendblue, the inbox and campaigns. The full platform adds the
-- Home CRM (dashboard, pipeline, contacts, tasks, calendar, funded advances)
-- and calling through Twilio. The platform owner turns it on per company once
-- they've paid.
--
-- RLS is on with a read policy only, so nobody signed in to the app (not even
-- a company admin) can change it. Unlock from the Supabase SQL editor:
--   insert into org_plans (org_id, full_platform, note) values ('<org id>', true, 'Paid $5,000')
--   on conflict (org_id) do update set full_platform = excluded.full_platform, note = excluded.note, updated_at = now();
create table org_plans (
  org_id uuid primary key references organizations(id) on delete cascade,
  full_platform boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);

alter table org_plans enable row level security;

create policy org_plans_read on org_plans for select using (org_id = current_org_id());
