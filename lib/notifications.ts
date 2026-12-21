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
    day?: number;
    docType?: string;
    expiresAt?: string;
    moduleName?: string;
    totalAgents?: number;
    zeroProductionNames?: string[];
    milestone?: number;
    requestId?: string;
    requesterName?: string;
    fromCompLevel?: string | null;
    toCompLevel?: string | null;
    approved?: boolean;
    teams?: { managerName: string; active: number; total: number }[];
    expired?: boolean;
  };
  // F90_STALLED reuses `day` above; BOOK_SCRUB_REMINDER carries no payload.
  // ANNUITY_CROSS_SELL reuses clientName/policyId above (already carried
  // by BIG_DEAL_SUBMITTED/AUTOMATION_RULE respectively).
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
  if (n.type === "COMPLIANCE_NUDGE") {
    return `Day ${n.payload?.day ?? 7}: you still haven't logged any carrier writing numbers — add them on your Profile to stay compliant.`;
  }
  if (n.type === "COMPLIANCE_EXPIRING") {
    const date = n.payload?.expiresAt ? new Date(n.payload.expiresAt).toLocaleDateString() : "soon";
    const docType = n.payload?.docType ?? "compliance document";
    // Admin-targeted rows carry agentName (see notifyAllAdmins calls in
    // lib/complianceCheck.ts); agent-targeted rows don't.
    if (n.payload?.agentName) {
      return n.payload?.expired
        ? `${n.payload.agentName}'s ${docType} expired today — now out of compliance.`
        : `${n.payload.agentName}'s ${docType} expires ${date}.`;
    }
    return n.payload?.expired
      ? `Your ${docType} expired today — you're out of compliance until it's renewed.`
      : `Your ${docType} expires ${date} — renew it to stay compliant.`;
  }
  if (n.type === "ANNUITY_READINESS") {
    return `You've completed ${n.payload?.moduleName ?? "the annuity training module"} — you're annuity-ready. Start flagging annuity candidates in your Book of Business.`;
  }
  if (n.type === "ANNUITY_CROSS_SELL") {
    return `${n.payload?.clientName ?? "A client"} is due for their annual review — a good fit to discuss an annuity.`;
  }
  if (n.type === "DOWNLINE_DIGEST") {
    const base = `${n.payload?.count ?? 0} of ${n.payload?.totalAgents ?? 0} agents on your team submitted business this week.`;
    const zero = n.payload?.zeroProductionNames ?? [];
    return zero.length > 0 ? `${base} No activity from: ${zero.join(", ")}.` : base;
  }
  if (n.type === "PREMIUM_MILESTONE") {
    return `You've crossed $${(n.payload?.milestone ?? 0).toLocaleString()} in issued premium!`;
  }
  if (n.type === "F90_STALLED") {
    return n.payload?.agentName
      ? `${n.payload.agentName} has had no First 90 Days onboarding progress in ${n.payload?.day ?? 7}+ days.`
      : `No onboarding progress in ${n.payload?.day ?? 3}+ days — pick up where you left off on your First 90 Days.`;
  }
  if (n.type === "BOOK_SCRUB_REMINDER") {
    return "Take a few minutes to scrub your Book of Business before the weekend — follow up on stale leads and clear anything stuck.";
  }
  if (n.type === "PROMOTION_THRESHOLD") {
    // Current rows carry the full rendered message directly (it depends on
    // which comp track — Personal or Team Volume — and Team Volume rungs
    // need context a bare template can't reconstruct, like which specific
    // downline titles are still missing). Older rows from before that only
    // carry count/moduleName/milestone, so fall back to the old template.
    if (n.payload?.message) return n.payload.message;
    const threshold = n.payload?.milestone ?? 0;
    const nextLabel = n.payload?.moduleName ?? "your next level";
    return (n.payload?.count ?? 0) >= 100
      ? `You've hit $${threshold.toLocaleString()} in issued AP this month — you qualify for ${nextLabel}!`
      : `You're at ${n.payload?.count ?? 0}% of the $${threshold.toLocaleString()} needed for ${nextLabel} this month.`;
  }
  if (n.type === "AGENCY_DIGEST") {
    const teams = n.payload?.teams ?? [];
    const base = `${n.payload?.count ?? 0} of ${n.payload?.totalAgents ?? 0} agents agency-wide submitted business this week.`;
    const breakdown = teams.map((t) => `${t.managerName}: ${t.active}/${t.total}`).join(", ");
    return breakdown ? `${base} By team — ${breakdown}.` : base;
  }
  if (n.type === "COMP_CHANGE_REQUESTED") {
    return `${n.payload?.requesterName ?? "A manager"} wants to change ${n.payload?.agentName ?? "an agent"}'s comp level from ${n.payload?.fromCompLevel ?? "(none)"} to ${n.payload?.toCompLevel ?? "(none)"} — review on the Hierarchy page.`;
  }
  if (n.type === "COMP_CHANGE_DECIDED") {
    return n.payload?.approved
      ? `Your request to change ${n.payload?.agentName ?? "an agent"}'s comp level to ${n.payload?.toCompLevel ?? "(none)"} was approved.`
      : `Your request to change ${n.payload?.agentName ?? "an agent"}'s comp level to ${n.payload?.toCompLevel ?? "(none)"} was declined.`;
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
    if (n.payload?.policyId) return `/book-of-business`;
  }
  if (n.type === "COMPLIANCE_NUDGE") {
    return "/profile";
  }
  if (n.type === "COMPLIANCE_EXPIRING") {
    return n.payload?.agentName ? "/admin/agency-settings?tab=compliance" : "/profile";
  }
  if (n.type === "ANNUITY_CROSS_SELL") {
    return "/book-of-business";
  }
  if (n.type === "DOWNLINE_DIGEST") {
    return "/hierarchy";
  }
  if (n.type === "PREMIUM_MILESTONE") {
    return "/dashboard";
  }
  if (n.type === "F90_STALLED") {
    return n.payload?.agentName ? "/hierarchy" : "/f90";
  }
  if (n.type === "BOOK_SCRUB_REMINDER") {
    return "/book-of-business";
  }
  if (n.type === "PROMOTION_THRESHOLD") {
    return "/dashboard";
  }
  if (n.type === "COMP_CHANGE_REQUESTED" || n.type === "COMP_CHANGE_DECIDED") {
    return "/hierarchy";
  }
  if (n.type === "AGENCY_DIGEST") {
    return "/hierarchy";
  }
  return null;
}
