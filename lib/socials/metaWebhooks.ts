import { NextRequest, NextResponse } from "next/server";
import type { SocialPlatform } from "@prisma/client";
import { db } from "@/lib/db";
import { requireEnv } from "@/lib/socials/oauth/env";
import { parseMetaSignedRequest } from "@/lib/socials/metaSignedRequest";

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

async function readSignedRequest(request: NextRequest): Promise<string | null> {
  // Meta posts this as a standard form field, not JSON.
  const form = await request.formData().catch(() => null);
  const value = form?.get("signed_request");
  return typeof value === "string" ? value : null;
}

/** Meta's "Deauthorize Callback URL" for one product (Instagram or
 * Threads) — required before that product can leave Development mode.
 * Fired when someone removes the app's access from outside this app (the
 * platform's own Accounts Center), so the matching SocialAccount is
 * marked REVOKED the same way a failed token refresh would mark it
 * NEEDS_REAUTH — see lib/socials/tokens.ts. */
export function createDeauthorizeHandler(platform: SocialPlatform, secretEnvVar: string) {
  return async function POST(request: NextRequest) {
    const signedRequest = await readSignedRequest(request);
    if (!signedRequest) return NextResponse.json({ error: "Missing signed_request." }, { status: 400 });

    const payload = parseMetaSignedRequest(signedRequest, requireEnv(secretEnvVar));
    if (!payload?.user_id) return NextResponse.json({ error: "Invalid signed_request." }, { status: 400 });

    await db.socialAccount.updateMany({
      where: { platform, externalId: payload.user_id },
      data: { status: "REVOKED" },
    });
    return NextResponse.json({ ok: true });
  };
}

/** Meta's "Data Deletion Request Callback URL" for one product — same
 * signed_request contract as the deauthorize callback, but must respond
 * with {url, confirmation_code} pointing at a status page Meta (or the
 * person who asked) can check. The deletion itself happens synchronously
 * here (removing the connected account + its stored tokens), so the
 * status page has nothing further to report by the time anyone visits it. */
export function createDataDeletionHandler(platform: SocialPlatform, secretEnvVar: string, statusPath: string) {
  return async function POST(request: NextRequest) {
    const signedRequest = await readSignedRequest(request);
    if (!signedRequest) return NextResponse.json({ error: "Missing signed_request." }, { status: 400 });

    const payload = parseMetaSignedRequest(signedRequest, requireEnv(secretEnvVar));
    if (!payload?.user_id) return NextResponse.json({ error: "Invalid signed_request." }, { status: 400 });

    await db.socialAccount.deleteMany({ where: { platform, externalId: payload.user_id } });

    const confirmationCode = payload.user_id;
    return NextResponse.json({
      url: `${baseUrl()}${statusPath}?id=${encodeURIComponent(confirmationCode)}`,
      confirmation_code: confirmationCode,
    });
  };
}

/** The status page Meta's data-deletion contract points to — deletion
 * already ran synchronously in the POST handler above, so this just
 * confirms it. */
export function createDataDeletionStatusHandler() {
  return function GET(request: NextRequest) {
    const id = request.nextUrl.searchParams.get("id") ?? "unknown";
    return NextResponse.json({
      confirmation_code: id,
      status: "This account's data has been deleted from Agent Accelerator.",
    });
  };
}
