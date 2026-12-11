import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { setOutboundSecret, type OutboundSecretKey } from "@/lib/outbound/secrets";

const AGENT_KEYS: OutboundSecretKey[] = ["sendblue_api_key", "sendblue_api_secret"];
const ADMIN_ONLY_KEYS: OutboundSecretKey[] = ["google_service_account"];

export async function POST(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const key = body?.key as OutboundSecretKey | undefined;
  const value = body?.value as string | undefined;
  if (!key || typeof value !== "string" || !value.trim()) {
    return NextResponse.json({ error: "key and value are required" }, { status: 400 });
  }

  if (AGENT_KEYS.includes(key)) {
    await setOutboundSecret(key, auth.session.user.id, value);
    return NextResponse.json({ ok: true });
  }

  // The Google service account is agency-wide (agentUserId: null — see
  // OutboundSecret's own doc comment), so only an admin can set it.
  if (ADMIN_ONLY_KEYS.includes(key)) {
    if (auth.session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await setOutboundSecret(key, null, value);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown key" }, { status: 400 });
}
