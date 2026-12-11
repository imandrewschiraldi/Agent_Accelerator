import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";
import type { ContactSentiment } from "@prisma/client";

const LabelSchema = z.object({
  sentiment: z.enum(["POSITIVE", "INTERESTED", "NEUTRAL", "NEGATIVE"]),
});

/** Cheap first-pass labeling of an inbound SMS reply — Haiku, not Sonnet,
 *  since this is pure classification, not a conversation (see Phase 4's
 *  spec: "Haiku labeling, Sonnet replies"). Never returns NEW/BOOKED —
 *  those are set elsewhere (a fresh import, a completed booking), not
 *  something an inbound message's own wording implies. */
export async function labelInboundSentiment(body: string): Promise<ContactSentiment> {
  try {
    const response = await getAnthropicClient().messages.parse({
      model: "claude-haiku-5-5",
      max_tokens: 256,
      system:
        "Classify the sentiment of this SMS reply from a final-expense insurance " +
        "lead who was texted about scheduling a call. Respond with exactly one label.",
      messages: [{ role: "user", content: body }],
      output_config: { format: zodOutputFormat(LabelSchema) },
    });
    return response.parsed_output?.sentiment ?? "NEUTRAL";
  } catch {
    // Labeling is advisory (drives the Inbox's own sentiment badge, not
    // anything compliance-critical) — never let a labeling failure block
    // the rest of the inbound pipeline.
    return "NEUTRAL";
  }
}
