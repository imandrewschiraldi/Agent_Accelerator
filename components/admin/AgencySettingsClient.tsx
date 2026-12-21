"use client";

import { AdminTabs, useActiveAdminTab, type AdminTab } from "@/components/admin/AdminTabs";
import { CompliancePanel } from "@/components/admin/CompliancePanel";
import { QuickLinksAdminPanel } from "@/components/admin/QuickLinksAdminPanel";
import { ManagerBrandingAdminPanel } from "@/components/admin/ManagerBrandingAdminPanel";

const TABS: AdminTab[] = [
  { key: "compliance", label: "Compliance" },
  { key: "quick-links", label: "Quick Links" },
  { key: "branding", label: "Manager Branding" },
];

/** Consolidates three previously-separate sidebar items — Compliance,
 *  Quick Links, Manager Branding — into one tabbed page. All three are
 *  occasional admin-only config screens with no day-to-day traffic.
 *  Default tab stays "compliance": existing notification deep-links to
 *  this page (lib/complianceCheck.ts) assume that's what loads. */
export function AgencySettingsClient() {
  const active = useActiveAdminTab(TABS);

  return (
    <AdminTabs tabs={TABS} activeKey={active}>
      {active === "compliance" && <CompliancePanel />}
      {active === "quick-links" && <QuickLinksAdminPanel />}
      {active === "branding" && <ManagerBrandingAdminPanel />}
    </AdminTabs>
  );
}
