import "server-only";
import twilio from "twilio";
import { adminDb } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";

export async function getTwilioSecrets(agentId: string) {
  const { data } = await adminDb()
    .from("agent_secrets")
    .select("twilio_auth_token, twilio_api_key_secret")
    .eq("agent_id", agentId)
    .maybeSingle();
  return { authToken: decrypt(data?.twilio_auth_token), apiKeySecret: decrypt(data?.twilio_api_key_secret) };
}

/** Short-lived token for the browser dialer (Twilio Voice JS SDK). */
export function voiceAccessToken(opts: {
  accountSid: string;
  apiKeySid: string;
  apiKeySecret: string;
  twimlAppSid: string;
  identity: string;
}) {
  const { AccessToken } = twilio.jwt;
  const token = new AccessToken(opts.accountSid, opts.apiKeySid, opts.apiKeySecret, {
    identity: opts.identity,
    ttl: 3600,
  });
  token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: opts.twimlAppSid, incomingAllow: false }));
  return token.toJwt();
}

export function validTwilioSignature(authToken: string, signature: string | null, url: string, params: Record<string, string>) {
  if (!signature) return false;
  return twilio.validateRequest(authToken, signature, url, params);
}

export function twiml() {
  return new twilio.twiml.VoiceResponse();
}
