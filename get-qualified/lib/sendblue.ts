import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";

const BASE = process.env.SENDBLUE_API_BASE ?? "https://api.sendblue.co";

export interface SendblueCreds {
  apiKey: string;
  apiSecret: string;
  fromNumber: string;
}

export async function getSendblueCreds(agentId: string, fromNumber: string | null): Promise<SendblueCreds | null> {
  const { data } = await adminDb()
    .from("agent_secrets")
    .select("sendblue_api_key, sendblue_api_secret")
    .eq("agent_id", agentId)
    .maybeSingle();
  const apiKey = decrypt(data?.sendblue_api_key);
  const apiSecret = decrypt(data?.sendblue_api_secret);
  if (!apiKey || !apiSecret || !fromNumber) return null;
  return { apiKey, apiSecret, fromNumber };
}

export interface SendResult {
  messageHandle: string | null;
  status: string;
}

export async function sendText(creds: SendblueCreds, to: string, content: string): Promise<SendResult> {
  const appUrl = process.env.APP_URL;
  const res = await fetch(`${BASE}/api/send-message`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sb-api-key-id": creds.apiKey,
      "sb-api-secret-key": creds.apiSecret,
    },
    body: JSON.stringify({
      number: to,
      from_number: creds.fromNumber,
      content,
      ...(appUrl
        ? { status_callback: `${appUrl}/api/webhooks/sendblue?token=${process.env.SENDBLUE_WEBHOOK_SECRET ?? ""}` }
        : {}),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { message_handle?: string; status?: string; error_message?: string };
  if (!res.ok || json.status === "ERROR") {
    throw new Error(`Sendblue ${res.status}: ${json.error_message ?? JSON.stringify(json)}`);
  }
  // A 2xx means "accepted"; delivery arrives later on the status callback.
  return { messageHandle: json.message_handle ?? null, status: json.status ?? "QUEUED" };
}
