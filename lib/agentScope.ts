// Shared by every org-wide/personal production query (lib/productionAnalytics.ts,
// lib/personalDashboard.ts, lib/agencyDashboard.ts) so a manager's "My Team"
// toggle on the Agency Dashboard can filter to several agents at once, the
// same way a single agent's own dashboard already filters to just them.
export type AgentScope = string | string[] | null;

// `excludeIds` folds a demo-overlay's `notIn` into the SAME `agentId` filter
// object instead of a second spread — two separate `{ agentId: ... }` object
// spreads would silently drop whichever one came first (object spread
// replaces the whole key, it doesn't merge nested fields), so a Demo-Mode
// manager's "My Team" scope would otherwise disappear the moment demo data
// is overlaid on top of it.
export function agentScopeWhere(
  scope: AgentScope,
  excludeIds?: string[],
): { agentId?: { equals?: string; in?: string[]; notIn?: string[] } } {
  const filter: { equals?: string; in?: string[]; notIn?: string[] } = {};
  if (scope) {
    if (Array.isArray(scope)) filter.in = scope;
    else filter.equals = scope;
  }
  if (excludeIds?.length) filter.notIn = excludeIds;
  return Object.keys(filter).length ? { agentId: filter } : {};
}
