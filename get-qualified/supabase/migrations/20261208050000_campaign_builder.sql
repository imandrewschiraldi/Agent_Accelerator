-- Campaign builder: per-campaign sending hours and days, a start date, per-campaign
-- AI replies, and A/B versions of a step's text.

alter table public.campaigns
  -- Hours in each lead's own time zone. Always kept inside the company's legal
  -- window (organizations.quiet_hours_end .. quiet_hours_start).
  add column send_start_hour smallint not null default 10 check (send_start_hour between 0 and 23),
  add column send_end_hour smallint not null default 19 check (send_end_hour between 1 and 24),
  -- 0 = Sunday … 6 = Saturday
  add column send_days smallint[] not null default '{1,2,3,4,5}',
  -- Nothing goes out before this (Start later).
  add column starts_at timestamptz,
  -- Whether the AI answers replies from this campaign's leads.
  add column ai_replies boolean not null default true,
  add column updated_at timestamptz not null default now();

alter table public.campaign_steps
  -- Extra versions of the text for an A/B test. Each lead gets one at random;
  -- message_template is version A.
  add column variants text[] not null default '{}';

alter table public.outbound_queue
  -- Which version was sent (0 = A), for A/B results.
  add column variant smallint;

create index if not exists outbound_queue_step_status on public.outbound_queue (step_id, status);
