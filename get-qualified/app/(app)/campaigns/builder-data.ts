import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CampaignPayload } from "@/lib/campaign-actions";
import type { SampleLead } from "@/components/CampaignBuilder";
import { localParts } from "@/lib/time";
import { formatPhone } from "@/lib/phone";
import type { Agent, Campaign, CampaignStep, Organization } from "@/lib/types";

function localInput(iso: string | null, timeZone: string) {
  if (!iso) return null;
  const p = localParts(new Date(iso), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Everything the campaign builder needs, for a new campaign or an existing one. */
export async function builderProps(supabase: SupabaseClient, agent: Agent, org: Organization, campaign?: Campaign, steps: CampaignStep[] = []) {
  const [{ count: untexted }, { data: sampleRow }, { data: main }] = await Promise.all([
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("texting_status", "untexted"),
    supabase.from("contacts").select("owner_name, business_name, state, extra").eq("agent_id", agent.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("campaigns").select("id, name").eq("agent_id", agent.id).eq("is_morning_default", true).maybeSingle(),
  ]);
  const sample: SampleLead = sampleRow
    ? { owner_name: sampleRow.owner_name || "Maria Lopez", business_name: sampleRow.business_name || "Lopez Auto Repair", state: sampleRow.state, extra: sampleRow.extra ?? {} }
    : { owner_name: "Maria Lopez", business_name: "Lopez Auto Repair", state: "TX", extra: {} };

  const [first, ...rest] = steps;
  const initial: CampaignPayload = {
    id: campaign?.id ?? null,
    name: campaign?.name ?? "",
    main: campaign ? campaign.is_morning_default : !main,
    first: first
      ? { id: first.id, message: first.message_template, use_ai: first.use_ai, variants: first.variants ?? [] }
      : { id: null, message: "", use_ai: false, variants: [] },
    followups: campaign
      ? rest.map((s, i) => ({
          id: s.id,
          message: s.message_template,
          use_ai: s.use_ai,
          wait_days: Math.max(1, s.day_offset - (i === 0 ? first.day_offset : rest[i - 1].day_offset)),
          phone: s.phone_priority,
        }))
      : [
          { id: null, message: "", use_ai: false, wait_days: 1, phone: 2 },
          { id: null, message: "", use_ai: false, wait_days: 2, phone: 3 },
        ],
    start_hour: campaign?.send_start_hour ?? 10,
    end_hour: campaign?.send_end_hour ?? 19,
    days: campaign?.send_days ?? [1, 2, 3, 4, 5],
    ai_replies: campaign?.ai_replies ?? true,
    starts_at: localInput(campaign?.starts_at ?? null, org.timezone),
    daily_cap: agent.daily_send_cap,
    interval_min: agent.send_interval_min_sec,
    interval_max: agent.send_interval_max_sec,
    intent: "start",
  };

  return {
    initial,
    sample,
    agentName: agent.full_name,
    company: org.name,
    bookingLink: agent.booking_link ?? "",
    sendFrom: agent.sendblue_phone_number ? formatPhone(agent.sendblue_phone_number) : null,
    sheetTitle: agent.sheet_title,
    untexted: untexted ?? 0,
    otherMain: main && main.id !== campaign?.id ? (main.name as string) : null,
    legal: { start: org.quiet_hours_end, end: org.quiet_hours_start },
    timeZone: org.timezone,
  };
}
