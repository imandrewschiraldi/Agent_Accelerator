import { getOutboundSecret } from "@/lib/outbound/secrets";
import { SendblueProvider } from "@/lib/outbound/telephony/sendblue";
import type { TelephonyProvider } from "@/lib/outbound/telephony/types";

export type { TelephonyProvider } from "@/lib/outbound/telephony/types";

/** The one place that knows which concrete provider this app currently
 *  uses — everything else (sending engine, inbound webhook) only ever
 *  talks to the TelephonyProvider interface. Swapping providers later is
 *  changing this one function (and adding the new adapter file), not
 *  touching any of those call sites. */
export async function getTelephonyProviderForAgent(
  agentUserId: string,
): Promise<TelephonyProvider | null> {
  const [apiKey, apiSecret] = await Promise.all([
    getOutboundSecret("sendblue_api_key", agentUserId),
    getOutboundSecret("sendblue_api_secret", agentUserId),
  ]);
  if (!apiKey || !apiSecret) return null;
  return new SendblueProvider(apiKey, apiSecret);
}
