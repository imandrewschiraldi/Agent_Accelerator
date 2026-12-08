import { tokenMatches } from "@/lib/webhook-auth";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { toE164 } from "@/lib/phone";
import { haltContact } from "@/lib/campaigns";
import { ensureDeal } from "@/lib/deals";

// Calendly / Cal.com "booking created" webhook:
//   https://<app>/api/webhooks/booking?token=<BOOKING_WEBHOOK_SECRET>&agent=<agent id>
// Finds the invitee's phone anywhere in the payload and tags the contact Booked.
function findPhones(value: unknown, key = "", out: string[] = []): string[] {
  if (typeof value === "string" && /phone|sms|text_reminder|number/i.test(key)) {
    const p = toE164(value);
    if (p) out.push(p);
  } else if (Array.isArray(value)) {
    value.forEach((v) => findPhones(v, key, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // Calendly puts custom answers in { question, answer } pairs.
      const label = k === "answer" && typeof (value as Record<string, unknown>).question === "string" ? String((value as Record<string, unknown>).question) : k;
      findPhones(v, label, out);
    }
  }
  return out;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (!tokenMatches(url.searchParams.get("token"), process.env.BOOKING_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const agentId = url.searchParams.get("agent");
  const body = await request.json().catch(() => null);
  const phones = [...new Set(findPhones(body))];
  if (!agentId || phones.length === 0) return NextResponse.json({ ok: true, matched: 0 });

  const db = adminDb();
  const { data: rows } = await db
    .from("contact_phones")
    .select("contact_id, org_id")
    .eq("agent_id", agentId)
    .in("phone_e164", phones);
  for (const r of rows ?? []) {
    await db.from("contacts").update({ sentiment_tag: "booked", ai_paused: true }).eq("id", r.contact_id);
    await haltContact(r.contact_id as string, "booked");
    await ensureDeal(r.contact_id as string, "contacted");
    await db.from("alerts").insert({
      org_id: r.org_id,
      agent_id: agentId,
      contact_id: r.contact_id,
      kind: "booked",
      message: "A lead booked a call.",
    });
  }
  return NextResponse.json({ ok: true, matched: rows?.length ?? 0 });
}
