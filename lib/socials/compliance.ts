import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";

const ComplianceSchema = z.object({
  status: z.enum(["CLEAN", "FLAGGED"]),
  notes: z
    .string()
    .describe("Empty string if CLEAN. If FLAGGED, a short, specific explanation of what's risky and why."),
});

export type ComplianceResult = { status: "CLEAN" | "FLAGGED"; notes: string };

/** Shared by the AI caption generator and the Clips pipeline (every
 * ClipSegment runs through this before an agent can post it) — a
 * licensed life/final-expense/annuity agency's marketing carries real
 * regulatory risk, so content implying a guaranteed return or an
 * unlicensed claim gets flagged with an explanation rather than silently
 * going out. This is advisory, not a substitute for actual compliance
 * review — "CLEAN" here means "nothing obvious," not "legally cleared." */
export async function checkMarketingCompliance(text: string): Promise<ComplianceResult> {
  try {
    const response = await getAnthropicClient().messages.parse({
      model: "claude-sonnet-5-5",
      max_tokens: 512,
      system: `You are a compliance reviewer for a licensed life insurance, final-expense, and annuity agency's marketing content (social media posts, video captions, and clips).

Flag content (status: FLAGGED) that:
- Guarantees or implies a guaranteed investment return, guaranteed approval, or guaranteed payout amount.
- Makes an unlicensed financial, legal, tax, or medical claim or recommendation.
- Promises a specific dollar outcome without qualification (e.g. "you'll get $50,000 back").
- Misrepresents who is reaching out or what the product is (e.g. implying a government program or a free giveaway with no strings).
- Uses high-pressure or deceptive scare tactics about death, illness, or financial ruin to force a decision.

Respond CLEAN for everything else, including casual or informal tone, recruiting content, "day in the life" posts, motivational content, and general insurance education that doesn't make the specific claims above. This is about regulatory risk, not politeness or professionalism.`,
      messages: [{ role: "user", content: text }],
      output_config: { format: zodOutputFormat(ComplianceSchema) },
    });
    return response.parsed_output ?? { status: "FLAGGED", notes: "Compliance check didn't return a result — review manually before posting." };
  } catch {
    // Fail closed, not open — an agency's marketing compliance should
    // never silently pass through as "clean" just because the AI call
    // itself failed.
    return { status: "FLAGGED", notes: "The compliance check failed to run — review manually before posting." };
  }
}
