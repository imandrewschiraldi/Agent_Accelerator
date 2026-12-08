import { db } from "@/lib/db";

/** Writes one audit row for a User.compLevel change — called from every
 *  place compLevel can be edited (the admin Agents page, the Hierarchy
 *  drill-down) so there's a single paper trail regardless of which screen
 *  made the change. No-ops when the value didn't actually change (e.g. the
 *  admin Agents PATCH route sends compLevel on every save whether or not
 *  it's different). */
export async function logCommissionLevelChange(
  userId: string,
  fromCompLevel: string | null,
  toCompLevel: string | null,
  changedById: string | null,
) {
  if (fromCompLevel === toCompLevel) return;
  await db.commissionLevelChangeHistory.create({
    data: { userId, fromCompLevel, toCompLevel, changedById },
  });
}
