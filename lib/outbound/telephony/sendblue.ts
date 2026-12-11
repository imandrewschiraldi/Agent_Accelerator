import type {
  InboundWebhookEvent,
  NormalizedMessageStatus,
  SendMessageInput,
  SendMessageResult,
  TelephonyProvider,
} from "@/lib/outbound/telephony/types";

const SEND_URL = "https://api.sendblue.co/api/send-message";

// Sendblue's own status vocabulary — ERROR/DECLINED count as failed per
// the agency's own spec; everything else maps onto the normalized set.
const STATUS_MAP: Record<string, NormalizedMessageStatus> = {
  REGISTERED: "queued",
  PENDING: "queued",
  QUEUED: "queued",
  ACCEPTED: "queued",
  SENT: "sent",
  SUCCESS: "sent",
  DELIVERED: "delivered",
  RECEIVED: "delivered",
  ERROR: "failed",
  DECLINED: "failed",
};

function normalizeStatus(raw: string): NormalizedMessageStatus {
  return STATUS_MAP[raw] ?? "queued";
}

// Sendblue's inbound/status webhook payload shape (section 7 of the spec)
// — kept loose (not a strict interface) since this is the one place that
// has to tolerate whatever Sendblue actually sends, including fields this
// app doesn't use.
type SendbluePayload = {
  from_number?: string;
  to_number?: string;
  content?: string;
  media_url?: string | null;
  message_handle?: string;
  is_outbound?: boolean;
  status?: string;
  opted_out?: boolean;
};

export function createSendbluePayload(payload: unknown): payload is SendbluePayload {
  return typeof payload === "object" && payload !== null;
}

export class SendblueProvider implements TelephonyProvider {
  readonly name = "sendblue";

  constructor(
    private readonly apiKey: string,
    private readonly apiSecret: string,
  ) {}

  async sendMessage(input: SendMessageInput): Promise<SendMessageResult> {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "sb-api-key-id": this.apiKey,
        "sb-api-secret-key": this.apiSecret,
      },
      body: JSON.stringify({
        number: input.to,
        content: input.body,
        from_number: input.from,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.message_handle) {
      throw new Error(
        `Sendblue send failed (${res.status}): ${data?.error_message ?? data?.error ?? "unknown error"}`,
      );
    }
    return { providerId: data.message_handle };
  }

  parseWebhookEvent(payload: unknown): InboundWebhookEvent {
    if (!createSendbluePayload(payload)) {
      throw new Error("Sendblue webhook payload is not an object");
    }
    const body = payload as SendbluePayload;
    if (!body.message_handle) {
      throw new Error("Sendblue webhook payload missing message_handle");
    }

    // An is_outbound payload is Sendblue telling us about a message WE
    // sent (a delivery-status update), not a lead's reply — never treated
    // as an inbound message regardless of its own `content`.
    if (body.is_outbound) {
      return {
        kind: "status_update",
        update: {
          providerId: body.message_handle,
          status: normalizeStatus(body.status ?? ""),
        },
      };
    }

    return {
      kind: "inbound_message",
      message: {
        fromNumber: body.from_number ?? "",
        toNumber: body.to_number ?? "",
        body: body.content ?? "",
        mediaUrls: body.media_url ? [body.media_url] : [],
        providerId: body.message_handle,
        optedOut: body.opted_out === true,
      },
    };
  }
}
