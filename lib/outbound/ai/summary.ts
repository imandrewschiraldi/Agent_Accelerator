import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";

const SummarySchema = z.object({
  summary: z
    .string()
    .describe(
      "A terse, fragment-style recap for an agent glancing at their inbox list — not a full sentence. " +
        "Example style: 'Interested, beneficiary is her husband David Bass, clarified correct number.'",
    ),
});

export type SummaryParams = {
  beneficiary: string | null;
  productInterest: string | null;
  history: { role: "user" | "assistant"; content: string }[];
};

/** Regenerated after every inbound message (see lib/outbound/inboundPipeline.ts)
 *  so the Inbox's own "AI summary" banner always reflects the latest state of
 *  the conversation — independent of aiAutoReplyEnabled/aiPaused, since this
 *  is advisory for a human glancing at the thread, not part of the auto-reply
 *  decision itself. Haiku, not Sonnet — same "cheap classification, not a
 *  conversation" reasoning as labelInboundSentiment. */
export async function generateThreadSummary(params: SummaryParams): Promise<string | null> {
  if (params.history.length === 0) return null;
  try {
    const known = [
      params.beneficiary ? `Beneficiary on file: ${params.beneficiary}` : null,
      params.productInterest ? `Product interest: ${params.productInterest}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const response = await getAnthropicClient().messages.parse({
      model: "claude-haiku-5-5",
      max_tokens: 256,
      system:
        "Summarize this SMS conversation between an insurance agent's texting system and a final-expense " +
        "insurance lead, for an agent who's about to open the thread. Keep it to one short, terse, fragment-" +
        "style line — sentiment first, then any concrete facts the lead gave (beneficiary, timing, objections, " +
        "corrected info, etc). Skip anything not actually said in the conversation." +
        (known ? `\n\nKnown facts on file (only mention if relevant/confirmed in the conversation):\n${known}` : ""),
      messages: params.history.map((m) => ({ role: m.role, content: m.content })),
      output_config: { format: zodOutputFormat(SummarySchema) },
    });
    return response.parsed_output?.summary ?? null;
  } catch {
    // Advisory only — never let a summarization failure block the rest of
    // the inbound pipeline (same reasoning as labelInboundSentiment).
    return null;
  }
}
