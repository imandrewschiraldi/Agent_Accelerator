import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { getOutboundSecret } from "@/lib/outbound/secrets";

const PATCHABLE_FIELDS = [
  "sendblueNumber",
  "dailySendCap",
  "sendIntervalMinSec",
  "sendIntervalMaxSec",
  "aiSystemPrompt",
  "aiQualifyingRules",
  "aiAutoReplyEnabled",
  "sheetId",
  "sheetTab",
  "columnMap",
  "appointmentConfirmationTemplate",
  "appointmentReminderTemplate",
  "appointmentReminderLeadHours",
] as const;

export async function GET() {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const settings = await db.outboundAgentSettings.findUnique({
    where: { userId: auth.session.user.id },
  });
  const [sendblueKeyConfigured, sendblueSecretConfigured, googleConfigured] = await Promise.all([
    getOutboundSecret("sendblue_api_key", auth.session.user.id).then(Boolean),
    getOutboundSecret("sendblue_api_secret", auth.session.user.id).then(Boolean),
    getOutboundSecret("google_service_account", null).then(Boolean),
  ]);

  return NextResponse.json({
    settings,
    sendblueConfigured: sendblueKeyConfigured && sendblueSecretConfigured,
    googleConfigured,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  for (const field of PATCHABLE_FIELDS) {
    if (field in body) data[field] = body[field];
  }

  const settings = await db.outboundAgentSettings.upsert({
    where: { userId: auth.session.user.id },
    update: data,
    create: { userId: auth.session.user.id, ...data },
  });
  return NextResponse.json({ settings });
}
