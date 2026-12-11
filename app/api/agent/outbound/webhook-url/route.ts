import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { getOrCreateWebhookToken } from "@/lib/outbound/webhookToken";

export async function GET() {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const token = await getOrCreateWebhookToken(auth.session.user.id);
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return NextResponse.json({ url: `${baseUrl}/api/webhooks/sendblue/${token}` });
}
