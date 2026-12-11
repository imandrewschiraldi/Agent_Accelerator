// Provider-agnostic SMS layer — the agency hasn't committed to Sendblue
// specifically, so nothing in the sending engine or inbound webhook should
// import a Sendblue type/function directly. Swapping providers later means
// writing one new file that implements this interface, not touching the
// queue-processing or webhook code at all.

export type SendMessageInput = {
  to: string; // E.164
  from: string; // the agent's own number, E.164
  body: string;
  agentUserId: string;
};

export type SendMessageResult = {
  /** The provider's own id for this specific send — stored as
   *  Communication.providerId, and how a later status webhook finds the
   *  row to update. */
  providerId: string;
};

/** Normalized across providers — every provider-specific status string
 *  gets mapped to one of these before anything else in this app sees it. */
export type NormalizedMessageStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "failed"
  | "received";

export type InboundMessage = {
  fromNumber: string;
  toNumber: string;
  body: string;
  mediaUrls: string[];
  providerId: string;
  /** True if the PROVIDER itself already knows this number opted out
   *  (e.g. a carrier-level STOP) — independent of this app's own
   *  opt-out-keyword detection, which still runs regardless. */
  optedOut: boolean;
};

export type StatusUpdate = {
  providerId: string;
  status: NormalizedMessageStatus;
};

/** What an inbound webhook payload decodes to — either a message a lead
 *  sent in, or a delivery-status update for one this app sent out. Never
 *  both; the provider's own payload shape determines which. */
export type InboundWebhookEvent =
  | { kind: "inbound_message"; message: InboundMessage }
  | { kind: "status_update"; update: StatusUpdate };

export interface TelephonyProvider {
  readonly name: string;
  sendMessage(input: SendMessageInput): Promise<SendMessageResult>;
  /** Parses this provider's own webhook POST body into the normalized
   *  shape above — throws on a payload shape it doesn't recognize at all
   *  (not on a merely-ignorable one; see each implementation). */
  parseWebhookEvent(payload: unknown): InboundWebhookEvent;
}
