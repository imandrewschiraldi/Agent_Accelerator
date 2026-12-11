import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { setOutboundSecret, type OutboundSecretKey } from "@/lib/outbound/secrets";

// Outbound Suite is admin-only for now (see requireAdmin below), so the
// agent-vs-admin-only split this used to need no longer matters — every
// key is settable here, just always by an admin. google_service_account
// stays agency-wide (agentUserId: null); the rest are keyed to whichever
// admin account is using the suite, same as any other agentUserId.
const VALID_KEYS: OutboundSecretKey[] = ["sendblue_api_key", "sendblue_api_secret", "google_service_account"];

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const key = body?.key as OutboundSecretKey | undefined;
  const value = body?.value as string | undefined;
  if (!key || typeof value !== "string" || !value.trim()) {
    return NextResponse.json({ error: "key and value are required" }, { status: 400 });
  }
  if (!VALID_KEYS.includes(key)) {
    return NextResponse.json({ error: "Unknown key" }, { status: 400 });
  }

  const agentUserId = key === "google_service_account" ? null : auth.session.user.id;
  await setOutboundSecret(key, agentUserId, value);
  return NextResponse.json({ ok: true });
}
