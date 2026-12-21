"use client";

import { AdminTabs, useActiveAdminTab, type AdminTab } from "@/components/admin/AdminTabs";
import { PipelineStagesPanel } from "@/components/admin/PipelineStagesPanel";
import { CustomFieldsPanel } from "@/components/admin/CustomFieldsPanel";
import { AgencyOptionsPanel } from "@/components/admin/AgencyOptionsPanel";
import { AutomationsPanel } from "@/components/admin/AutomationsPanel";

const TABS: AdminTab[] = [
  { key: "stages", label: "Pipeline Stages" },
  { key: "fields", label: "Custom Fields" },
  { key: "tags", label: "Tags & Lead Types" },
  { key: "automations", label: "Automations" },
];

/** Consolidates four previously-separate sidebar items — Pipeline Stages,
 *  Custom Fields, Tags & Lead Types, Automations — into one tabbed page.
 *  All four are low-traffic config screens for how leads/the pipeline
 *  behave, not things an admin visits day to day. */
export function PipelineSettingsClient() {
  const active = useActiveAdminTab(TABS);

  return (
    <AdminTabs tabs={TABS} activeKey={active}>
      {active === "stages" && <PipelineStagesPanel />}
      {active === "fields" && <CustomFieldsPanel />}
      {active === "tags" && <AgencyOptionsPanel />}
      {active === "automations" && <AutomationsPanel />}
    </AdminTabs>
  );
}
