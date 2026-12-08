export const STAGES = [
  "new_lead",
  "contacted",
  "statements_requested",
  "submitted",
  "offer_received",
  "contract_out",
  "funded",
  "dead",
] as const;
export type DealStage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<DealStage, string> = {
  new_lead: "New Lead",
  contacted: "Contacted",
  statements_requested: "Statements Requested",
  submitted: "Submitted to Lenders",
  offer_received: "Offer Received",
  contract_out: "Contract Out",
  funded: "Funded",
  dead: "Dead / DQ",
};

export const DOC_CATEGORIES = ["bank_statements", "signed_app", "voided_check", "drivers_license", "contract", "other"] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];
export const DOC_LABELS: Record<DocCategory, string> = {
  bank_statements: "Bank Statements",
  signed_app: "Signed App",
  voided_check: "Voided Check",
  drivers_license: "Driver License",
  contract: "Contract",
  other: "Other",
};
