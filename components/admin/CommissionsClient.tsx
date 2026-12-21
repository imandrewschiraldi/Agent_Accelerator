"use client";

import { AdminTabs, useActiveAdminTab, type AdminTab } from "@/components/admin/AdminTabs";
import { CarrierRatesPanel } from "@/components/admin/CarrierRatesPanel";
import { CommissionImportPanel } from "@/components/admin/CommissionImportPanel";

const TABS: AdminTab[] = [
  { key: "rates", label: "Carrier Rates" },
  { key: "import", label: "Commission Import" },
];

/** Consolidates two previously-separate sidebar items — Carrier Rates,
 *  Commission Import — into one tabbed page. Both are carrier/comp data
 *  screens an admin uses together when setting up or reconciling
 *  commissions. (Carrier Resources, a different feature — contact info and
 *  links per carrier — stays its own separate page.) */
export function CommissionsClient() {
  const active = useActiveAdminTab(TABS);

  return (
    <AdminTabs tabs={TABS} activeKey={active}>
      {active === "rates" && <CarrierRatesPanel />}
      {active === "import" && <CommissionImportPanel />}
    </AdminTabs>
  );
}
