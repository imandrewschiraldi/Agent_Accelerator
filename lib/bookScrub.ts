import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

/** A simple Friday-afternoon nudge to every active user with a Book of
 *  Business — review stale leads and clear anything stuck before the
 *  weekend. No condition beyond "active": unlike the other nudges here,
 *  this isn't based on any particular signal, just a standing weekly
 *  habit reminder. */
export async function runBookScrubReminder() {
  const users = await db.user.findMany({
    where: { active: true, role: { in: ["AGENT", "MANAGER", "ADMIN"] } },
    select: { id: true },
  });

  for (const user of users) {
    await db.notification.create({ data: { userId: user.id, type: "BOOK_SCRUB_REMINDER", payload: {} } });
    await sendPushToUser(user.id, {
      title: "Friday Book Scrub",
      body: "Take a few minutes to scrub your Book of Business before the weekend — follow up on stale leads and clear anything stuck.",
      url: "/book-of-business",
    });
  }

  return { sent: users.length };
}
