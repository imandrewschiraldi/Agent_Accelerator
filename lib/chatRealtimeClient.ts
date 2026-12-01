"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Browser-only Supabase client for Team Chat's realtime "ping" subscription
 * (see the ChatChannelPing model's doc comment for the full picture).
 * Lazily created and cached so every ChatRoom mount/remount shares one
 * websocket connection instead of opening a fresh one each time.
 *
 * Returns null — never throws — when the public env vars aren't configured,
 * which is the normal case for local dev (that Postgres instance isn't the
 * real Supabase project the production database runs on, so there's
 * nothing for Realtime to connect to there). ChatRoom falls back to its
 * existing poll loop whenever this is null, so local dev's behavior is
 * completely unchanged.
 */
let cached: SupabaseClient | null | undefined;

export function getChatRealtimeClient(): SupabaseClient | null {
  if (cached !== undefined) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  cached = url && key ? createClient(url, key) : null;
  return cached;
}
