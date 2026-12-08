-- Home CRM lock. Every company starts with the Outbound Suite only; the Home
-- CRM (dashboard, pipeline, contacts, tasks, calendar, funded advances) is
-- unlocked per company by the platform owner once they've paid for it.
--
-- RLS is on with a read policy only, so nobody signed in to the app (not even
-- a company admin) can change it. Unlock from the Supabase SQL editor:
--   insert into org_plans (org_id, crm_unlocked, note) values ('<org id>', true, 'Paid $5,000')
--   on conflict (org_id) do update set crm_unlocked = excluded.crm_unlocked, note = excluded.note, updated_at = now();
create table org_plans (
  org_id uuid primary key references organizations(id) on delete cascade,
  crm_unlocked boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);

alter table org_plans enable row level security;

create policy org_plans_read on org_plans for select using (org_id = current_org_id());
