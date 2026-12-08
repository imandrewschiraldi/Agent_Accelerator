import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cached: SupabaseClient<any, "public", "public", any, any> | null = null;

/**
 * Service-role client. Bypasses RLS — use only in cron jobs, webhooks and
 * server code that has already checked who the caller is.
 */
export function adminDb() {
  // Untyped schema (no generated types yet); rows are cast at the call sites.
  if (!cached) {
    cached = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
