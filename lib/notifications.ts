export type NotificationRecord = {
  id: string;
  type: string;
  payload: {
    count?: number;
    category?: string;
    targetValue?: number;
    test?: boolean;
    agentName?: string;
    clientName?: string;
    annualPremium?: number;
    leadId?: string;
    policyId?: string;
    ruleName?: string;
    message?: string;
  };
  read: boolean;
  createdAt: string;
};

const GOAL_CATEGORY_LABELS: Record<string, string> = {
  MONTHLY_AP: "Monthly Annual Premium",
  ANNUAL_AP: "Annual Premium",
  ISSUED_PREMIUM: "Issued Premium",
  POLICY_COUNT: "Policy Count",
  INCOME: "Income",
  RECRUITING: "Recruiting",
};

export function notificationMessage(n: NotificationRecord) {
  if (n.payload?.test) {
    return "Test notification — everything's wired up correctly.";
  }
  if (n.type === "GOAL_ACHIEVED") {
    const label = GOAL_CATEGORY_LABELS[n.payload?.category ?? ""] ?? "Goal";
    return `${label} goal reached`;
  }
  if (n.type === "BIG_DEAL_SUBMITTED") {
    const ap = n.payload?.annualPremium ?? 0;
    return `${n.payload?.agentName ?? "An agent"} submitted a $${ap.toLocaleString()} AP policy for ${n.payload?.clientName ?? "a client"}`;
  }
  if (n.type === "CLIENT_INFO_SUBMITTED") {
    return `${n.payload?.clientName ?? "A client"} submitted their secure info — check their Client Suitability Sheet`;
  }
  if (n.type === "AUTOMATION_RULE") {
    return n.payload?.message ?? n.payload?.ruleName ?? "An automation fired";
  }
  return `${n.payload?.count ?? ""} new lead${n.payload?.count === 1 ? "" : "s"} assigned to you`;
}

/** Where clicking a notification should go, or null for one with nowhere
 *  to send the agent (e.g. a goal/leaderboard milestone). CLIENT_INFO_SUBMITTED
 *  and AUTOMATION_RULE are the only types that carry a leadId/policyId — see
 *  app/api/secure-info/[token]/route.ts and lib/automationEngine.ts, the
 *  only places that set them. */
export function notificationHref(n: NotificationRecord): string | null {
  if (n.type === "CLIENT_INFO_SUBMITTED" && n.payload?.leadId) {
    return `/agent/leads/${n.payload.leadId}`;
  }
  if (n.type === "AUTOMATION_RULE") {
    if (n.payload?.leadId) return `/agent/leads/${n.payload.leadId}`;
    if (n.payload?.policyId) return `/agent/book-of-business`;
  }
  return null;
}
