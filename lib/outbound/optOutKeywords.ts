/** CTIA's own canonical short-code opt-out keywords — carriers already
 *  enforce an exact (whole-message, case-insensitive) match on these
 *  themselves at the network level for any registered number, so this
 *  app matches the same way rather than scanning for the word "stop"
 *  anywhere in a sentence, which would false-positive on something like
 *  "please stop by my house." */
const OPT_OUT_KEYWORDS = new Set([
  "stop",
  "stopall",
  "unsubscribe",
  "cancel",
  "end",
  "quit",
]);

export function isOptOutMessage(body: string): boolean {
  const normalized = body.trim().toLowerCase().replace(/[.!?]+$/, "");
  return OPT_OUT_KEYWORDS.has(normalized);
}
