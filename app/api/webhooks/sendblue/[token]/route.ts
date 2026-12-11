import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { db } from "@/lib/db";
import { getTelephonyProviderForAgent } from "@/lib/outbound/telephony";
import { handleInboundMessage } from "@/lib/outbound/inboundPipeline";

export const dynamic = "force-dynamic";

/**
 * Inbound telephony webhook — one unguessable URL per agent (see
 * OutboundAgentSettings.webhookToken), same convention as the GroupMe
 * bridge's own token. Named "sendblue" since that's the only provider
 * implemented so far, but the actual parsing goes through
 * getTelephonyProviderForAgent (lib/outbound/telephony), never a
 * Sendblue-specific type directly — swapping providers later means a new
 * adapter file, not a new route.
 *
 * Resolves 200 immediately and does the real work in after(), per the
 * spec's explicit "fast 200, work after" requirement for this webhook —
 * unlike every other webhook in this app (GroupMe, base44), which finish
 * their work before responding.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const settings = await db.outboundAgentSettings.findUnique({ where: { webhookToken: token } });
  if (!settings) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const payload = await req.json().catch(() => null);
  if (!payload) return NextResponse.json({ ok: true });

  const provider = await getTelephonyProviderForAgent(settings.userId);
  if (!provider) return NextResponse.json({ ok: true });

  let event;
  try {
    event = provider.parseWebhookEvent(payload);
  } catch {
    return NextResponse.json({ ok: true }); // unrecognized payload shape — nothing to do
  }

  if (event.kind === "status_update") {
    await db.communication
      .update({ where: { providerId: event.update.providerId }, data: { status: event.update.status } })
      .catch(() => {}); // no matching send (e.g. a status for a message sent before this app tracked it)
    return NextResponse.json({ ok: true });
  }

  after(() => handleInboundMessage(settings.userId, event.message));
  return NextResponse.json({ ok: true });
}
