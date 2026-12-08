-- Integrations tab: company-wide keys an admin enters in the app, plus an
-- optional per-agent Claude key. Values are AES-GCM encrypted by the app
-- (APP_ENCRYPTION_KEY). No RLS policies: only the service role reads these.

alter table public.agent_secrets add column anthropic_api_key text;

create table public.org_secrets (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  anthropic_api_key text,
  google_service_account_email text,
  google_service_account_private_key text,
  updated_at timestamptz not null default now()
);
alter table public.org_secrets enable row level security;
