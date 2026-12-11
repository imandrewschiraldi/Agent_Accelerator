import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { db } from "@/lib/db";
import { syncAgentSheet } from "@/lib/outbound/sheetSync";

export const dynamic = "force-dynamic";

/**
 * Google Drive push-notification callback for a watched sheet file (see
 * lib/outbound/googleSheets.ts's registerDriveWatch). No request body —
 * everything Drive tells us is in headers. Channel/resource ids plus our
 * own channelToken (echoed back exactly as we handed it to Drive at watch
 * time) are the whole authorization check, same convention as the GroupMe
 * webhook's unguessable token.
 *
 * Always resolves 200 for a syntactically valid ping, even one we end up
 * ignoring (the initial "sync" verification state, a stale/superseded
 * channel) — Drive retries on non-2xx, which would just re-send the same
 * ping we already decided to skip.
 */
export async function POST(req: NextRequest) {
  const channelId = req.headers.get("x-goog-channel-id");
  const resourceId = req.headers.get("x-goog-resource-id");
  const resourceState = req.headers.get("x-goog-resource-state");
  const channelToken = req.headers.get("x-goog-channel-token");
  if (!channelId || !resourceId) return NextResponse.json({ ok: true });

  const settings = await db.outboundAgentSettings.findFirst({
    where: { driveChannelId: channelId },
    select: { userId: true, driveResourceId: true, driveChannelToken: true },
  });
  if (
    !settings ||
    settings.driveResourceId !== resourceId ||
    settings.driveChannelToken !== channelToken
  ) {
    return NextResponse.json({ ok: true });
  }

  // "sync" is Drive's own channel-verification ping sent once right after
  // registration, not a real file change — nothing to re-sync yet.
  if (resourceState !== "change") return NextResponse.json({ ok: true });

  after(() => syncAgentSheet(settings.userId, "drive_webhook"));
  return NextResponse.json({ ok: true });
}
