import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import type { NotificationType, Prisma } from "@prisma/client";

/** Notifies every active ADMIN user — several agency-wide alerts (At-Risk/
 *  Chargeback, Promotion Threshold qualification, comp-change requests)
 *  need every admin to see them, not just one hardcoded account. */
export async function notifyAllAdmins(
  type: NotificationType,
  payload: Prisma.InputJsonValue,
  push: { title: string; body: string; url: string },
) {
  const admins = await db.user.findMany({ where: { role: "ADMIN", active: true }, select: { id: true } });
  if (admins.length === 0) return;

  await db.notification.createMany({ data: admins.map((a) => ({ userId: a.id, type, payload })) });
  for (const admin of admins) {
    await sendPushToUser(admin.id, push);
  }
}
