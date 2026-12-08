import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { getSendblueCreds, sendText } from "@/lib/sendblue";

export const dynamic = "force-dynamic";

/** Thread for one contact: details, numbers, and the unified text/call timeline. */
export async function GET(_req: Request, ctx: { params: Promise<{ contactId: string }> }) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { contactId } = await ctx.params;
  const [{ data: contact }, { data: phones }, { data: comms }] = await Promise.all([
    s.supabase.from("contacts").select("*").eq("id", contactId).maybeSingle(),
    s.supabase.from("contact_phones").select("*").eq("contact_id", contactId).order("priority"),
    s.supabase.from("communications").select("*").eq("contact_id", contactId).order("created_at"),
  ]);
  if (!contact) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ contact, phones, communications: comms });
}

/** Manual text from the agent. */
export async function POST(request: Request, ctx: { params: Promise<{ contactId: string }> }) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { contactId } = await ctx.params;
  const { phoneId, body } = (await request.json().catch(() => ({}))) as { phoneId?: string; body?: string };
  const text = String(body ?? "").trim();
  if (!text) return NextResponse.json({ error: "Empty message" }, { status: 400 });

  // RLS check: the agent (or their admin) must be able to see this number.
  const { data: phone } = await s.supabase
    .from("contact_phones")
    .select("id, phone_e164, contact_id, agent_id, org_id")
    .eq("id", phoneId ?? "")
    .eq("contact_id", contactId)
    .maybeSingle();
  if (!phone) return NextResponse.json({ error: "Number not found" }, { status: 404 });

  const { data: optOut } = await s.supabase
    .from("opt_outs")
    .select("phone_e164")
    .eq("org_id", phone.org_id)
    .eq("phone_e164", phone.phone_e164)
    .maybeSingle();
  if (optOut) return NextResponse.json({ error: "This number opted out. It can't be texted." }, { status: 409 });

  // Texts go out from the contact owner's line.
  const { data: owner } = await adminDb().from("agents").select("id, sendblue_phone_number").eq("id", phone.agent_id).single();
  const creds = owner ? await getSendblueCreds(owner.id as string, owner.sendblue_phone_number as string | null) : null;
  if (!creds) return NextResponse.json({ error: "Sendblue isn't set up for this agent (Integrations)." }, { status: 400 });

  try {
    const r = await sendText(creds, phone.phone_e164, text);
    await adminDb().from("communications").insert({
      org_id: phone.org_id,
      agent_id: phone.agent_id,
      contact_id: contactId,
      phone_id: phone.id,
      type: "sms",
      direction: "outbound",
      body_or_transcript: text,
      status: r.status,
      provider_id: r.messageHandle,
    });
    await adminDb().from("contacts").update({ last_outbound_at: new Date().toISOString(), is_texted: true }).eq("id", contactId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
