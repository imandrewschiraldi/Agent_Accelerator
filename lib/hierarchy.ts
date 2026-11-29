import { db } from "@/lib/db";

/** This user plus every descendant under them in the manager hierarchy
 *  (direct reports, their reports, and so on) — breadth-first over
 *  `User.managerId`, same as a raw recursive SQL query would walk it, but
 *  done in one round trip: every user's own (id, managerId) pair is small
 *  enough to fetch in full and walk in memory, rather than one query per
 *  level of the org chart. Used to scope the Agency Hall of Fame track to
 *  "you and your downline" rather than the whole org. */
export async function getDownlineIds(rootUserId: string): Promise<string[]> {
  const everyone = await db.user.findMany({
    select: { id: true, managerId: true },
  });
  const childrenByManager = new Map<string, string[]>();
  for (const user of everyone) {
    if (!user.managerId) continue;
    const siblings = childrenByManager.get(user.managerId);
    if (siblings) siblings.push(user.id);
    else childrenByManager.set(user.managerId, [user.id]);
  }

  const all = new Set<string>([rootUserId]);
  let frontier = [rootUserId];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const childId of childrenByManager.get(id) ?? []) {
        if (!all.has(childId)) {
          all.add(childId);
          next.push(childId);
        }
      }
    }
    frontier = next;
  }

  return [...all];
}
