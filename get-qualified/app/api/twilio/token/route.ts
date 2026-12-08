import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { getTwilioSecrets, voiceAccessToken } from "@/lib/twilio";
import { LOCKED_MESSAGE, fullPlatform } from "@/lib/plan";

export const dynamic = "force-dynamic";

/** Token for the in-browser dialer. */
export async function GET() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { agent } = s;
  if (!(await fullPlatform(agent.org_id))) return NextResponse.json({ error: LOCKED_MESSAGE }, { status: 403 });
  const { apiKeySecret } = await getTwilioSecrets(agent.id);
  if (!agent.twilio_account_sid || !agent.twilio_api_key_sid || !apiKeySecret || !agent.twilio_twiml_app_sid) {
    return NextResponse.json({ error: "Twilio calling isn't set up. Add your Twilio details on Integrations." }, { status: 400 });
  }
  if (!agent.sendblue_phone_number) {
    return NextResponse.json({ error: "Add your Sendblue number on Integrations so calls show the same number." }, { status: 400 });
  }
  const token = voiceAccessToken({
    accountSid: agent.twilio_account_sid,
    apiKeySid: agent.twilio_api_key_sid,
    apiKeySecret,
    twimlAppSid: agent.twilio_twiml_app_sid,
    identity: agent.id,
  });
  return NextResponse.json({ token });
}
