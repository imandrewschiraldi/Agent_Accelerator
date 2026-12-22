import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { OAUTH_ADAPTERS, platformFromSlug } from "@/lib/socials/oauth";
import { upsertSocialAccount } from "@/lib/socials/accounts";
import { syncAccountAnalytics } from "@/lib/socials/analytics";

export const dynamic = "force-dynamic";

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const { platform: slug } = await params;
  const redirectBase = new URL("/socials/connections", request.url);

  function fail(message: string) {
    const res = NextResponse.redirect(new URL(`${redirectBase.pathname}?error=${encodeURIComponent(message)}`, request.url));
    res.cookies.delete(`socials_oauth_state_${slug}`);
    res.cookies.delete(`socials_oauth_pkce_${slug}`);
    return res;
  }

  const session = await auth();
  if (!session) return NextResponse.redirect(new URL("/login", request.url));

  const platform = platformFromSlug(slug);
  if (!platform) return NextResponse.json({ error: `Unknown platform "${slug}".` }, { status: 404 });

  const adapter = OAUTH_ADAPTERS[platform];
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");

  const expectedState = request.cookies.get(`socials_oauth_state_${slug}`)?.value;
  const codeVerifier = request.cookies.get(`socials_oauth_pkce_${slug}`)?.value;

  if (providerError) return fail(providerError);
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail("This connection attempt expired or was tampered with — try connecting again.");
  }

  try {
    const redirectUri = `${baseUrl()}/api/socials/oauth/${slug}/callback`;
    const tokens = await adapter.exchangeCode({ code, redirectUri, codeVerifier });
    const profile = await adapter.fetchProfile(tokens.accessToken);
    const account = await upsertSocialAccount({ userId: session.user.id, platform, profile, tokens });
    // Awaited (not fire-and-forget) — this function's serverless instance
    // can be frozen the moment the response goes out, so a detached
    // background promise risks never finishing. Errors here don't fail
    // the connection itself, just skip the head start on real numbers
    // (tomorrow's cron still picks it up — see
    // app/api/cron/socials-analytics-sync).
    await syncAccountAnalytics(account).catch((err) => console.error("Initial analytics sync failed", err));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't finish connecting this account.";
    return fail(message);
  }

  const res = NextResponse.redirect(new URL(`${redirectBase.pathname}?connected=${slug}`, request.url));
  res.cookies.delete(`socials_oauth_state_${slug}`);
  res.cookies.delete(`socials_oauth_pkce_${slug}`);
  return res;
}
