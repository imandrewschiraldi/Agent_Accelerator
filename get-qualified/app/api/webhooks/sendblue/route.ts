import { NextResponse, after } from "next/server";
import { tokenMatches } from "@/lib/webhook-auth";
import { handleCallLog, handleInbound, handleStatusCallback, type SendbluePayload } from "@/lib/inbound";

export const maxDuration = 300;

// Configure in Sendblue as https://<app>/api/webhooks/sendblue?token=<SENDBLUE_WEBHOOK_SECRET>
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!tokenMatches(token, process.env.SENDBLUE_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const payload = (await request.json().catch(() => null)) as SendbluePayload | null;
  if (!payload) return NextResponse.json({ ok: true });

  // Answer right away so Sendblue doesn't redeliver; do the work afterwards.
  after(async () => {
    try {
      if (payload.type === "call_log" || "call_id" in payload) await handleCallLog(payload);
      else if (payload.is_outbound) await handleStatusCallback(payload);
      else await handleInbound(payload);
    } catch (err) {
      console.error("Sendblue webhook failed", err);
    }
  });
  return NextResponse.json({ ok: true });
}
