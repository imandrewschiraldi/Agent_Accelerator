import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";

// Companies start on the Outbound Suite (sheet sync + AI texting via Sendblue).
// The full platform (Home CRM + Twilio calling) is turned on per company by
// the platform owner in org_plans.

/** Home CRM paths, locked until the company is on the full platform. */
export const HOME_PREFIXES = ["/dashboard", "/pipeline", "/contacts", "/tasks", "/calendar", "/advances"];

export function isHomePath(path: string) {
  return HOME_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export const LOCKED_MESSAGE = "Calling and the Home CRM come with the full platform.";

/** True once the company has paid for the full platform. Cached per request. */
export const fullPlatform = cache(async (orgId: string): Promise<boolean> => {
  const { data } = await adminDb().from("org_plans").select("full_platform").eq("org_id", orgId).maybeSingle();
  return !!data?.full_platform;
});

/** For Home CRM and calling server actions: sends a locked company to the upgrade screen. */
export async function requireFullPlatform(orgId: string) {
  if (!(await fullPlatform(orgId))) redirect("/dashboard");
}
