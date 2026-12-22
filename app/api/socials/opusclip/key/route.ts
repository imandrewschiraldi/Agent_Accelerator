import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { getOutboundSecret, setOutboundSecret, deleteOutboundSecret } from "@/lib/outbound/secrets";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const configured = await getOutboundSecret("opusclip_api_key", guard.session.user.id).then(Boolean);
  return NextResponse.json({ configured });
}

export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const body = (await request.json().catch(() => null)) as { apiKey?: string } | null;
  const apiKey = body?.apiKey?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "Paste your OpusClip API key first." }, { status: 400 });
  }
  await setOutboundSecret("opusclip_api_key", guard.session.user.id, apiKey);
  return NextResponse.json({ configured: true });
}

export async function DELETE() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  await deleteOutboundSecret("opusclip_api_key", guard.session.user.id);
  return NextResponse.json({ configured: false });
}
