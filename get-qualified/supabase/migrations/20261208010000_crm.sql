-- CRM modules that replace Salesforce for an MCA shop: deal pipeline,
-- underwriting + document vault, lender submissions, tasks/callbacks,
-- calendar events and the activity timeline.

alter table public.agents add column commission_split_pct numeric not null default 50;
alter table public.contacts add column ai_summary text;

create type public.deal_stage as enum (
  'new_lead', 'contacted', 'statements_requested', 'submitted', 'offer_received', 'contract_out', 'funded', 'dead'
);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  stage public.deal_stage not null default 'new_lead',
  amount_requested numeric,
  -- Points the shop earns on the funded amount (e.g. 8 = 8%).
  commission_points numeric not null default 8,
  -- Underwriting
  monthly_gross_revenue numeric,
  avg_daily_balance numeric,
  nsf_count int,
  existing_positions int,
  time_in_business text,
  credit_score int,
  use_of_funds text,
  dead_reason text,
  stage_changed_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.deals (agent_id, stage);
create unique index deals_one_open_per_contact on public.deals (contact_id) where stage not in ('funded', 'dead');

create table public.deal_stage_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  deal_id uuid not null references public.deals (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  from_stage public.deal_stage,
  to_stage public.deal_stage not null,
  changed_by uuid references public.agents (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.deal_stage_history (contact_id, created_at);

create type public.doc_category as enum ('bank_statements', 'signed_app', 'voided_check', 'drivers_license', 'contract', 'other');

-- Files live in the private Storage bucket "documents" at <org_id>/<contact_id>/<uuid>-<name>.
-- The app reads and writes them server-side with the service role after an RLS check here.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  deal_id uuid references public.deals (id) on delete set null,
  category public.doc_category not null,
  file_name text not null,
  storage_path text not null unique,
  size_bytes bigint,
  uploaded_by uuid references public.agents (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.documents (contact_id);

create type public.submission_status as enum ('pending', 'approved', 'declined', 'counter_offer');

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  deal_id uuid not null references public.deals (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  lender_name text not null,
  offer_amount numeric,
  factor_rate numeric,
  term_days int,
  payment_frequency public.payment_frequency not null default 'daily',
  payment_amount numeric,
  status public.submission_status not null default 'pending',
  is_winning boolean not null default false,
  notes text,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.submissions (deal_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  deal_id uuid references public.deals (id) on delete set null,
  title text not null,
  due_at timestamptz not null,
  done_at timestamptz,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.tasks (agent_id, done_at, due_at);

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text,
  notes text,
  created_at timestamptz not null default now()
);
create index on public.calendar_events (agent_id, starts_at);

alter table public.deals enable row level security;
alter table public.deal_stage_history enable row level security;
alter table public.documents enable row level security;
alter table public.submissions enable row level security;
alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;

do $$
declare t text;
begin
  foreach t in array array['deals','deal_stage_history','documents','submissions','tasks','calendar_events']
  loop
    execute format($f$
      create policy %1$s_rw on public.%1$s for all
      using (agent_id = auth.uid() or (org_id = public.current_org_id() and public.is_org_admin()))
      with check (agent_id = auth.uid() or (org_id = public.current_org_id() and public.is_org_admin()))
    $f$, t);
  end loop;
end $$;

-- Private bucket for the document vault (no storage policies: service role only).
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
on conflict (id) do nothing;
