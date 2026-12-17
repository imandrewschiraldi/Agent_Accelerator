import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { OAUTH_ADAPTERS, platformFromSlug } from "@/lib/socials/oauth";
import { generatePkcePair } from "@/lib/socials/oauth/x";

export const dynamic = "force-dynamic";

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 600,
  path: "/",
};

/** Kicks off one platform's OAuth dance for the signed-in agent — every
 * platform's own developer app must have
 * `{NEXTAUTH_URL}/api/socials/oauth/{slug}/callback` registered as an
 * allowed redirect URI, exactly, before this will work. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const session = await auth();
  if (!session) return NextResponse.redirect(new URL("/login", request.url));

  const { platform: slug } = await params;
  const platform = platformFromSlug(slug);
  if (!platform) {
    return NextResponse.json({ error: `Unknown platform "${slug}".` }, { status: 404 });
  }

  const adapter = OAUTH_ADAPTERS[platform];
  const redirectUri = `${baseUrl()}/api/socials/oauth/${slug}/callback`;
  const state = randomBytes(16).toString("hex");

  const pkce = adapter.usesPkce ? generatePkcePair() : null;

  let authorizeUrl: string;
  try {
    authorizeUrl = adapter.buildAuthorizeUrl({ redirectUri, state, codeChallenge: pkce?.codeChallenge });
  } catch (err) {
    const message = err instanceof Error ? err.message : "This platform isn't configured yet.";
    return NextResponse.redirect(new URL(`/socials/connections?error=${encodeURIComponent(message)}`, request.url));
  }

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(`socials_oauth_state_${slug}`, state, COOKIE_OPTS);
  if (pkce) res.cookies.set(`socials_oauth_pkce_${slug}`, pkce.codeVerifier, COOKIE_OPTS);
  return res;
}
