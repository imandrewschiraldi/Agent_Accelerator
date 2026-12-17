import type { SocialPlatform } from "@prisma/client";

export type OAuthTokenResult = {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  grantedScopes?: string[];
};

export type ConnectedProfile = {
  externalId: string;
  displayName: string;
  avatarUrl?: string;
  /** Platform-specific extras stored on SocialAccount.metadata — e.g. the
   * linked Facebook Page's own access token for Instagram/Facebook
   * posting, which is different from the user access token this module
   * otherwise deals in. */
  metadata?: Record<string, unknown>;
};

/** One per platform — the only per-platform surface the OAuth routes
 * themselves need to know about. `usesPkce` is true only for X today;
 * everything else is a standard authorization-code exchange. */
export type PlatformOAuthAdapter = {
  platform: SocialPlatform;
  usesPkce: boolean;
  /** Env var names holding this platform's own app credentials — kept as
   * names (not the values) so callers can give a clear "X isn't
   * configured yet" error instead of a confusing downstream failure. */
  clientIdEnvVar: string;
  clientSecretEnvVar: string;
  scopes: string[];
  buildAuthorizeUrl(params: { redirectUri: string; state: string; codeChallenge?: string }): string;
  exchangeCode(params: { code: string; redirectUri: string; codeVerifier?: string }): Promise<OAuthTokenResult>;
  refreshToken?(refreshToken: string): Promise<OAuthTokenResult>;
  fetchProfile(accessToken: string): Promise<ConnectedProfile>;
};
