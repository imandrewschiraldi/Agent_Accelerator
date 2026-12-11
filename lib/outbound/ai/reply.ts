import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";
import type { OfferedSlot } from "@/lib/outbound/ai/availability";

const AiReplySchema = z.object({
  reply: z
    .string()
    .describe("The exact SMS text to send back to the lead. Empty string only when needsHuman is true."),
  needsHuman: z
    .boolean()
    .describe("True if a human agent (not the AI) needs to take over this conversation from here."),
  bookAppointment: z
    .object({
      slotIndex: z.number().int().describe("Index into the Available slots list below."),
      confirmed: z
        .boolean()
        .describe("True only on the turn where the lead just said yes to the reconfirmation question."),
    })
    .nullable(),
});

export type AiReplyResult = z.infer<typeof AiReplySchema>;

export type AiReplyParams = {
  agentName: string;
  contactFirstName: string;
  customInstructions: string | null;
  qualifyingRules: string | null;
  history: { role: "user" | "assistant"; content: string }[];
  offeredSlots: OfferedSlot[];
  timeZone: string;
};

function formatSlot(slot: OfferedSlot, index: number, timeZone: string): string {
  const label = slot.start.toLocaleString("en-US", {
    timeZone,
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `Slot ${index} (${slot.period}): ${label}`;
}

/** The AI agent's conversational "brain" — labeling (lib/outbound/ai/
 *  labeling.ts) already ran separately; this is the Sonnet-driven reply +
 *  booking decision per the user's own 7-step script:
 *  1. Lead indicates interest in booking / responds to a scheduling ask.
 *  2. AI offers two concrete times within whichever half of day fits.
 *  3. Lead picks one.
 *  4. AI reconfirms with a pressure-close line before treating it as booked.
 *  5. Lead confirms (e.g. "yep").
 *  6. Only on THIS turn does bookAppointment come back with confirmed: true.
 *  7. The caller (lib/outbound/inboundPipeline.ts) writes the CalendarEvent.
 *
 *  The model never invents a time — it can only reference an index into
 *  the pre-computed, conflict-checked `offeredSlots` list, and the caller
 *  re-validates that slot is still free before actually booking it. */
export async function generateAiReply(params: AiReplyParams): Promise<AiReplyResult> {
  const slotLines = params.offeredSlots
    .map((s, i) => formatSlot(s, i, params.timeZone))
    .join("\n");

  const system = `You are ${params.agentName}'s SMS assistant, texting with ${params.contactFirstName}, a final-expense insurance lead who was texted about scheduling a quick call with ${params.agentName}.

Your only job in this conversation is to get the lead booked for a call, or to recognize when a human needs to take over, and to follow up warmly in between.

Booking flow (follow this exactly, over as many turns as it takes):
1. If the lead is interested in a call but hasn't said a time preference, ask whether morning or afternoon works better.
2. Once they say a period, offer exactly two concrete times from the "Available slots" list below that match that period. Never offer a time that isn't on that list, and never invent one.
3. Once the lead picks one of those two times, do NOT book it yet. First reconfirm with a line in this style (use the lead's first name and ${params.agentName}'s name naturally): "All right, ${params.contactFirstName}, and just to make sure, this is going to be the best time for you to speak, right? ${params.agentName}'s calendar books up fast, so just want to make sure we get you locked in there." Set bookAppointment to null on this turn.
4. Only once the lead clearly confirms yes to that reconfirmation (this exact next turn), set bookAppointment to { slotIndex, confirmed: true } with the slotIndex of the time they picked, and reply with a short friendly confirmation.

Available slots (the lead's own local time):
${slotLines || "(none available in the next few business days — tell the lead you'll have someone reach out directly to find a time.)"}

Other rules:
- Keep replies short, warm, and text-message length (1-3 sentences).
- Never give insurance pricing, underwriting, legal, or medical advice. If asked something like that, or if the lead is upset, confused, or explicitly asks for a person, set needsHuman to true and leave reply as an empty string — a human will take it from there, not you.
${params.customInstructions ? `- Agent's own instructions: ${params.customInstructions}` : ""}
${params.qualifyingRules ? `- Qualifying rules to keep in mind: ${params.qualifyingRules}` : ""}`;

  const response = await getAnthropicClient().messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 1024,
    system,
    messages: params.history.map((m) => ({ role: m.role, content: m.content })),
    output_config: { format: zodOutputFormat(AiReplySchema) },
  });

  return (
    response.parsed_output ?? {
      reply: "",
      needsHuman: true,
      bookAppointment: null,
    }
  );
}
