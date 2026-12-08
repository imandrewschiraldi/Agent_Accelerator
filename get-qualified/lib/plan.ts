import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";

/** Home CRM paths. Locked until the platform owner unlocks the company (org_plans). */
export const HOME_PREFIXES = ["/dashboard", "/pipeline", "/contacts", "/tasks", "/calendar", "/advances"];

export function isHomePath(path: string) {
  return HOME_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/** True once the company has paid for the Home CRM. Cached per request. */
export const crmUnlocked = cache(async (orgId: string): Promise<boolean> => {
  const { data } = await adminDb().from("org_plans").select("crm_unlocked").eq("org_id", orgId).maybeSingle();
  return !!data?.crm_unlocked;
});

/** For Home CRM server actions: sends a locked company to the upgrade screen. */
export async function requireCrm(orgId: string) {
  if (!(await crmUnlocked(orgId))) redirect("/dashboard");
}
