export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "NO_ANSWER",
  "APPOINTMENT_BOOKING",
  "SOLD",
  "NOT_INTERESTED",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const ACTIVE_STATUSES: LeadStatus[] = [
  "NEW",
  "CONTACTED",
  "NO_ANSWER",
  "APPOINTMENT_BOOKING",
  "NOT_INTERESTED",
];

// Not Interested no longer removes a lead from work — it stays visible
// (tagged) in the vault or in an agent's own book. Only Sold is a true
// dead-end.
export const ARCHIVED_STATUSES: LeadStatus[] = ["SOLD"];

export function isArchivedStatus(status: LeadStatus) {
  return ARCHIVED_STATUSES.includes(status);
}

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  NO_ANSWER: "No Answer",
  APPOINTMENT_BOOKING: "Appointment Booked",
  SOLD: "Sold",
  NOT_INTERESTED: "Not Interested",
};

// Every status uses the approved metal-*-surface gradient (same palette
// as buttons/KPI tiles/funnel bars/Underwriting Genie's result bands —
// see app/globals.css's .metal-*-surface classes) — nothing stays flat.
// badgeText is whichever of black/white reads against that hue's gradient
// (gray/teal/gold are light enough for black text; copper/red need white).
export const LEAD_STATUS_COLORS: Record<LeadStatus, { bg: string; text: string; border: string }> = {
  NEW: { bg: "metal-copper-surface", text: "text-white", border: "border-transparent" },
  CONTACTED: { bg: "metal-teal-surface", text: "text-black", border: "border-transparent" },
  NO_ANSWER: { bg: "metal-gray-surface", text: "text-black", border: "border-transparent" },
  APPOINTMENT_BOOKING: { bg: "metal-gold-surface", text: "text-black", border: "border-transparent" },
  SOLD: { bg: "metal-green-surface", text: "text-black", border: "border-transparent" },
  NOT_INTERESTED: { bg: "metal-red-surface", text: "text-white", border: "border-transparent" },
};
