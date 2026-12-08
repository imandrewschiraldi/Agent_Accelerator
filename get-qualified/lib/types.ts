export type SentimentTag = "new" | "positive" | "interested" | "neutral" | "negative" | "booked";
export type TextingStatus = "untexted" | "queued" | "texted" | "replied" | "opted_out" | "skipped";

export interface Organization {
  id: string;
  name: string;
  timezone: string;
  sync_time: string;
  sync_weekdays_only: boolean;
  require_consent: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
}

export interface Agent {
  id: string;
  org_id: string;
  full_name: string;
  email: string;
  role: "admin" | "agent";
  active: boolean;
  google_sheet_id: string | null;
  google_sheet_tab: string | null;
  sheet_title: string | null;
  sheet_can_edit: boolean;
  sheet_connected_at: string | null;
  drive_channel_id: string | null;
  drive_resource_id: string | null;
  sheet_column_map: Record<string, string> | null;
  sendblue_phone_number: string | null;
  twilio_account_sid: string | null;
  twilio_api_key_sid: string | null;
  twilio_twiml_app_sid: string | null;
  ai_system_prompt: string;
  ai_qualifying_rules: string;
  booking_link: string | null;
  ai_auto_reply_enabled: boolean;
  ai_fill_fields: boolean;
  ai_move_stages: boolean;
  ai_create_tasks: boolean;
  ai_read_statements: boolean;
  ai_call_summaries: boolean;
  ai_books_calls: boolean;
  google_calendar_id: string | null;
  meeting_minutes: number;
  booking_day_start: string;
  booking_day_end: string;
  daily_send_cap: number;
  send_interval_min_sec: number;
  send_interval_max_sec: number;
}

export interface Contact {
  id: string;
  org_id: string;
  agent_id: string;
  business_name: string;
  owner_name: string;
  monthly_revenue: number | null;
  time_in_business: string | null;
  state: string | null;
  notes: string | null;
  underwriting_notes: string;
  extra: Record<string, string>;
  consent: boolean | null;
  sentiment_tag: SentimentTag;
  texting_status: TextingStatus;
  skip_reason: string | null;
  is_texted: boolean;
  ai_paused: boolean;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  created_at: string;
}

export interface ContactPhone {
  id: string;
  contact_id: string;
  phone_e164: string;
  priority: number;
  status: "active" | "replied" | "cancelled" | "opted_out" | "invalid";
}

export interface Communication {
  id: string;
  contact_id: string;
  phone_id: string | null;
  type: "sms" | "call";
  direction: "inbound" | "outbound";
  body_or_transcript: string | null;
  duration_sec: number | null;
  status: string | null;
  recording_url: string | null;
  ai_generated: boolean;
  ai_summary: string | null;
  media_urls: string[] | null;
  created_at: string;
}

export interface Campaign {
  id: string;
  org_id: string;
  agent_id: string;
  name: string;
  is_active: boolean;
  is_morning_default: boolean;
  send_start_hour: number;
  send_end_hour: number;
  send_days: number[];
  starts_at: string | null;
  ai_replies: boolean;
  created_at: string;
}

export interface CampaignStep {
  id: string;
  campaign_id: string;
  step_order: number;
  day_offset: number;
  phone_priority: number;
  message_template: string;
  variants: string[];
  use_ai: boolean;
}
