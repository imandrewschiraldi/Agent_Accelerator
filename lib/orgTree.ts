import { db } from "@/lib/db";

/** Every descendant of `rootId` through User.managerId, at any depth — not
 *  just direct reports. One query per level of org depth. Shared by the
 *  Hierarchy page's full-downline tree view and the Team Volume
 *  promotion-threshold check (lib/promotionThresholds.ts), so "downline"
 *  means the same thing everywhere it's used. */
export async function getFullDownlineIds(rootId: string): Promise<string[]> {
  const all: string[] = [];
  let frontier = [rootId];
  while (frontier.length > 0) {
    const children = await db.user.findMany({ where: { managerId: { in: frontier } }, select: { id: true } });
    const ids = children.map((c) => c.id);
    if (ids.length === 0) break;
    all.push(...ids);
    frontier = ids;
  }
  return all;
}
