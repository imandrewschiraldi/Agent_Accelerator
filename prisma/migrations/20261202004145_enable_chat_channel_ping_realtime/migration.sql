-- Adds chat_channel_pings to Supabase's built-in `supabase_realtime`
-- publication, so ChatRoom's postgres_changes subscription actually
-- receives row changes on it (see lib/chatRealtime.ts / chatRealtimeClient.ts).
--
-- Wrapped to no-op cleanly in any environment where that publication
-- doesn't exist (plain local-dev Postgres has no Supabase extensions) or
-- where the table's already a member (re-running this migration by hand) —
-- `migrate deploy` must succeed identically on every environment, and this
-- statement is only ever meaningful on the real Supabase project.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE "chat_channel_pings";
EXCEPTION
  WHEN undefined_object THEN
    NULL;
  WHEN duplicate_object THEN
    NULL;
END $$;
