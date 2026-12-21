"use client";

import { AdminTabs, useActiveAdminTab, type AdminTab } from "@/components/admin/AdminTabs";
import { PageHeading } from "@/components/portal/PageHeading";
import { HierarchyPanel } from "@/components/portal/HierarchyPanel";
import { AgentsPanel } from "@/components/admin/AgentsPanel";

type Agent = Parameters<typeof AgentsPanel>[0]["initialAgents"][number];

const ADMIN_TABS: AdminTab[] = [
  { key: "hierarchy", label: "Hierarchy" },
  { key: "agents", label: "Agents" },
];
const MANAGER_TABS: AdminTab[] = [{ key: "hierarchy", label: "Hierarchy" }];

/** Consolidates the Agents page into Hierarchy for admins (Managers only
 *  ever had Hierarchy, so they keep that one tab with no bar shown — see
 *  AdminTabs). Stays at the /hierarchy route rather than a new one: a
 *  handful of existing notification deep-links (promotion alerts, the
 *  weekly agency digest, comp-level/on-free-leads change notices — see
 *  lib/promotionThresholds.ts, lib/downlineDigest.ts, lib/notifications.ts)
 *  already point bare visitors at "/hierarchy" expecting the Hierarchy
 *  view, which "hierarchy" staying the default tab preserves exactly. */
export function TeamClient({
  isAdmin,
  currentUserId,
  initialAgents,
}: {
  isAdmin: boolean;
  currentUserId: string | null;
  initialAgents: Agent[] | null;
}) {
  const tabs = isAdmin ? ADMIN_TABS : MANAGER_TABS;
  const active = useActiveAdminTab(tabs);

  return (
    <div>
      {active === "hierarchy" ? (
        <PageHeading slug="hierarchy" alt="Hierarchy" />
      ) : (
        <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
          Agents
        </h1>
      )}
      <AdminTabs tabs={tabs} activeKey={active}>
        {active === "hierarchy" && <HierarchyPanel />}
        {active === "agents" && isAdmin && (
          <AgentsPanel currentUserId={currentUserId} initialAgents={initialAgents ?? []} />
        )}
      </AdminTabs>
    </div>
  );
}
