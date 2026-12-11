/** Any non-empty value in the sheet/CSV's own consent column counts —
 *  never inferred, never defaulted true. "Require consent" is always on
 *  (not a switch the agent can turn off) per the compliance guardrails. */
export function hasConsent(consentRaw: string | null | undefined): boolean {
  return Boolean(consentRaw && consentRaw.trim().length > 0);
}
