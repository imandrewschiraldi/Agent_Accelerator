import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

/** Lazily-created singleton — same ad-hoc process.env.X convention this
 *  app uses everywhere else (see lib/db.ts), no new validated-env module.
 *  Reads ANTHROPIC_API_KEY, same env var name the SDK itself defaults to. */
export function getAnthropicClient(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}
