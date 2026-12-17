/** Throws a clear, actionable error instead of letting a missing
 * credential surface as a confusing downstream fetch failure — every
 * adapter's clientId/clientSecret getters route through this. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} isn't set — connect this platform's developer app and add its credentials before anyone can use this connection.`,
    );
  }
  return value;
}
