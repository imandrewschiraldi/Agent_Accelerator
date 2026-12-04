// The header's "quick links" grid (TopBarActions -> QuickLinksMenu) — one
// tile per outside platform agents jump to constantly (training camp,
// Family First Life's own portal, the state-licensing/appointment tools).
// Admin-managed (components/admin/QuickLinksAdminPanel.tsx) — was a
// hardcoded array here until the QuickLink model replaced it; this file now
// just holds the shared type + the db read used by the portal API route.
import { db } from "@/lib/db";

export type QuickLink = {
  id: string;
  name: string;
  url: string;
  logoUrl: string | null;
};

export async function getQuickLinks(): Promise<QuickLink[]> {
  return db.quickLink.findMany({
    orderBy: { order: "asc" },
    select: { id: true, name: true, url: true, logoUrl: true },
  });
}
