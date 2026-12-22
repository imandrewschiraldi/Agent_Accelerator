import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";
import { PLATFORM_LABELS } from "@/lib/socials/platformLabels";
import { db } from "@/lib/db";
import type { SocialPlatform } from "@prisma/client";

const CaptionSchema = z.object({
  caption: z.string().describe("The ready-to-post caption text, including any hashtags."),
});

export type GenerateCaptionParams = {
  platform: SocialPlatform;
  topic: string;
  tone?: string;
  /** When given, folds that agent's saved Brand Knowledge (voice/tone,
   * go-to and avoid phrases, compliance notes) into the system prompt. */
  userId?: string;
};

/** Drafts a caption for the Composer's "Generate caption" button — the
 * agent always reviews and can edit before posting; this never posts
 * anything on its own. Reuses the same Anthropic client and conventions
 * (claude-sonnet-5-5, zod-structured output) Outbound Suite's own AI
 * reply/labeling already use, not a second AI integration. */
export async function generateCaption(params: GenerateCaptionParams): Promise<string> {
  const platformLabel = PLATFORM_LABELS[params.platform];
  const brandProfile = params.userId
    ? await db.socialBrandProfile.findUnique({ where: { userId: params.userId } })
    : null;

  const brandSection = brandProfile
    ? `\n\nThis agent's saved brand voice — follow it:${
        brandProfile.tone ? `\n- Tone: ${brandProfile.tone}` : ""
      }${
        brandProfile.goToPhrases.length ? `\n- Go-to phrases to favor when they fit naturally: ${brandProfile.goToPhrases.join(", ")}` : ""
      }${
        brandProfile.avoidPhrases.length ? `\n- Never use these phrases or framings: ${brandProfile.avoidPhrases.join(", ")}` : ""
      }${
        brandProfile.complianceNotes ? `\n- Compliance notes: ${brandProfile.complianceNotes}` : ""
      }`
    : "";

  const system = `You write short-form social media captions for a licensed life insurance, final-expense, and annuity agent's own personal brand and recruiting content on ${platformLabel}.

Rules:
- Never guarantee investment returns, imply guaranteed approval, or make an unlicensed financial, legal, tax, or medical claim.
- Match ${platformLabel}'s typical caption length and tone (e.g. punchy and informal for Instagram/TikTok/Threads/X, a bit more professional for LinkedIn).
- At most 3 relevant hashtags — never hashtag-stuff.
- Write only the caption itself, nothing else (no "Here's a caption:" preamble).${brandSection}`;

  const response = await getAnthropicClient().messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 512,
    system,
    messages: [
      {
        role: "user",
        content: `Topic/notes: ${params.topic}${params.tone ? `\nTone: ${params.tone}` : ""}`,
      },
    ],
    output_config: { format: zodOutputFormat(CaptionSchema) },
  });

  return response.parsed_output?.caption ?? "";
}
