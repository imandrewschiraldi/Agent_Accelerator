import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Agent, Organization } from "@/lib/types";

/** Signed-in agent + org for pages and actions. Redirects to /login if none. */
export async function requireAgent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: agent } = await supabase.from("agents").select("*").eq("id", user.id).maybeSingle<Agent>();
  if (!agent || !agent.active) redirect("/login?error=no-agent");
  const { data: org } = await supabase.from("organizations").select("*").eq("id", agent.org_id).single<Organization>();
  if (!org) redirect("/login?error=no-org");
  return { supabase, user, agent, org };
}

/** Same as requireAgent for route handlers: returns null instead of redirecting. */
export async function agentOrNull() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: agent } = await supabase.from("agents").select("*").eq("id", user.id).maybeSingle<Agent>();
  if (!agent || !agent.active) return null;
  const { data: org } = await supabase.from("organizations").select("*").eq("id", agent.org_id).single<Organization>();
  if (!org) return null;
  return { supabase, user, agent, org };
}
