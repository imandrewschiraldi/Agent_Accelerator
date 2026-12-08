-- AI automations: fields and stages from texts, callback tasks, bank statement
-- reading, statements by text, booking in the chat, and call summaries.

-- Per-agent switches (all on by default except booking, which needs a calendar).
alter table public.agents
  add column ai_fill_fields boolean not null default true,
  add column ai_move_stages boolean not null default true,
  add column ai_create_tasks boolean not null default true,
  add column ai_read_statements boolean not null default true,
  add column ai_call_summaries boolean not null default true,
  add column ai_books_calls boolean not null default false,
  -- Google Calendar the AI books into; shared with the service account ("Make changes to events").
  add column google_calendar_id text,
  add column meeting_minutes int not null default 15 check (meeting_minutes between 10 and 120),
  add column booking_day_start text not null default '09:00',
  add column booking_day_end text not null default '17:00';

-- Which deal fields the AI filled, so the Underwriting form can mark them.
alter table public.deals add column ai_filled text[] not null default '{}';

-- What the AI read off a document.
alter table public.documents
  add column ai_status text check (ai_status in ('pending', 'done', 'skipped', 'error')),
  add column ai_extract jsonb,
  add column source text not null default 'upload' check (source in ('upload', 'text'));

-- Call summaries (the transcript stays in body_or_transcript).
alter table public.communications
  add column ai_summary text,
  add column media_urls text[];

-- Live transcription arrives in pieces; they're joined when the call ends.
create table public.call_transcript_lines (
  id bigint generated always as identity primary key,
  communication_id uuid not null references public.communications (id) on delete cascade,
  seq int not null,
  speaker text not null,
  text text not null,
  created_at timestamptz not null default now(),
  unique (communication_id, seq, speaker)
);
-- Service role only: no policies, so agents can't read it directly.
alter table public.call_transcript_lines enable row level security;

-- Meetings the AI booked, so the same slot isn't booked twice.
alter table public.calendar_events add column google_event_id text;
