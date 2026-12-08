import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";

// Company keys an admin enters on the Integrations page. Each falls back to
// the matching environment variable, so a deployment can use either.

interface OrgSecrets {
  anthropicApiKey: string | null;
  googleEmail: string | null;
  googlePrivateKey: string | null;
}

const cache = new Map<string, { value: OrgSecrets; expires: number }>();

export function clearOrgSecretsCache(orgId: string) {
  cache.delete(orgId);
}

export async function orgSecrets(orgId: string): Promise<OrgSecrets> {
  const hit = cache.get(orgId);
  if (hit && hit.expires > Date.now()) return hit.value;
  const { data } = await adminDb()
    .from("org_secrets")
    .select("anthropic_api_key, google_service_account_email, google_service_account_private_key")
    .eq("org_id", orgId)
    .maybeSingle();
  const value: OrgSecrets = {
    anthropicApiKey: decrypt(data?.anthropic_api_key) || null,
    googleEmail: (data?.google_service_account_email as string | null) || null,
    googlePrivateKey: decrypt(data?.google_service_account_private_key) || null,
  };
  cache.set(orgId, { value, expires: Date.now() + 60_000 });
  return value;
}

export interface GoogleServiceAccount {
  email: string;
  privateKey: string;
}

/** The service account agents share their sheets with: the company's, or the env default. */
export async function googleServiceAccount(orgId: string): Promise<GoogleServiceAccount | null> {
  const s = await orgSecrets(orgId);
  if (s.googleEmail && s.googlePrivateKey) return { email: s.googleEmail, privateKey: s.googlePrivateKey };
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return email && privateKey ? { email, privateKey } : null;
}

/** Claude key for an agent: their own if they added one, else the company's, else the env default. */
export async function anthropicKeyFor(agentId: string, orgId: string): Promise<{ key: string; source: "agent" | "company" } | null> {
  const { data } = await adminDb().from("agent_secrets").select("anthropic_api_key").eq("agent_id", agentId).maybeSingle();
  const own = decrypt(data?.anthropic_api_key);
  if (own) return { key: own, source: "agent" };
  const company = (await orgSecrets(orgId)).anthropicApiKey ?? process.env.ANTHROPIC_API_KEY;
  return company ? { key: company, source: "company" } : null;
}
