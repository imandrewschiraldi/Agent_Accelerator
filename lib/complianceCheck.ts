import { differenceInCalendarDays } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

// Exact-day matches (not >=) so a once-daily cron fires each nudge/warning
// exactly once per agent per milestone, instead of every day from that
// point forward — same reasoning as lib/annualReview.ts's own "safe to run
// more than once a day" guarantee, just via a day-count match instead of a
// state transition.
const ONBOARDING_NUDGE_DAYS = [7, 14];
const EXPIRATION_WARNING_DAYS_OUT = 30;

/** Day 7 & Day 14 after F90 enrollment: if the agent still has zero carrier
 *  writing numbers on file, nudge them to add some on Profile. */
export async function runOnboardingWritingNumberNudges(now: Date = new Date()) {
  const candidates = await db.user.findMany({
    where: { f90EnrolledAt: { not: null }, active: true },
    select: { id: true, name: true, email: true, f90EnrolledAt: true },
  });

  let sent = 0;
  for (const user of candidates) {
    const day = differenceInCalendarDays(now, user.f90EnrolledAt!);
    if (!ONBOARDING_NUDGE_DAYS.includes(day)) continue;

    const writingNumberCount = await db.agentCarrierWritingNumber.count({ where: { userId: user.id } });
    if (writingNumberCount > 0) continue;

    await db.notification.create({
      data: { userId: user.id, type: "COMPLIANCE_NUDGE", payload: { day } },
    });
    await sendPushToUser(user.id, {
      title: "Add Your Writing Numbers",
      body: `Day ${day}: you haven't logged any carrier writing numbers yet — add them on your Profile.`,
      url: "/profile",
    });
    sent++;
  }
  return { sent };
}

/** 30 days before a license/E&O/AML expiration date on file, warns the
 *  agent once so they have time to renew before it actually lapses. */
export async function runComplianceExpirationWarnings(now: Date = new Date()) {
  const users = await db.user.findMany({
    where: {
      active: true,
      OR: [{ licenseExpiresAt: { not: null } }, { eoExpiresAt: { not: null } }, { amlExpiresAt: { not: null } }],
    },
    select: { id: true, licenseExpiresAt: true, eoExpiresAt: true, amlExpiresAt: true },
  });

  const fields: { docType: string; expiresAt: Date | null }[] = [];
  let sent = 0;
  for (const user of users) {
    fields.length = 0;
    fields.push(
      { docType: "License", expiresAt: user.licenseExpiresAt },
      { docType: "E&O", expiresAt: user.eoExpiresAt },
      { docType: "AML", expiresAt: user.amlExpiresAt },
    );

    for (const { docType, expiresAt } of fields) {
      if (!expiresAt) continue;
      const daysOut = differenceInCalendarDays(expiresAt, now);
      if (daysOut !== EXPIRATION_WARNING_DAYS_OUT) continue;

      await db.notification.create({
        data: {
          userId: user.id,
          type: "COMPLIANCE_EXPIRING",
          payload: { docType, expiresAt: expiresAt.toISOString() },
        },
      });
      await sendPushToUser(user.id, {
        title: `${docType} Expiring Soon`,
        body: `Your ${docType} expires on ${expiresAt.toLocaleDateString()} — renew it to stay compliant.`,
        url: "/profile",
      });
      sent++;
    }
  }
  return { sent };
}

/** Fires once a module flagged isAnnuityReadinessModule has every one of
 *  its lessons completed by an agent — called from the lesson-complete
 *  route right after it records progress, rather than on a cron, since
 *  this is an event (finishing the last lesson) not a time-based check. */
export async function checkAnnuityReadiness(agentId: string, lessonId: string) {
  const trainingModule = await db.trainingModule.findFirst({
    where: { isAnnuityReadinessModule: true, chapters: { some: { lessons: { some: { id: lessonId } } } } },
    select: { id: true, title: true, chapters: { select: { lessons: { select: { id: true } } } } },
  });
  if (!trainingModule) return;

  const lessonIds = trainingModule.chapters.flatMap((c) => c.lessons.map((l) => l.id));
  if (lessonIds.length === 0) return;

  const completedCount = await db.trainingProgress.count({
    where: { agentId, lessonId: { in: lessonIds } },
  });
  if (completedCount < lessonIds.length) return;

  // Only ever fire once — a second lesson completion after the module is
  // already fully done (e.g. an agent re-checking a box) must not re-notify.
  const alreadyNotified = await db.notification.findFirst({
    where: { userId: agentId, type: "ANNUITY_READINESS" },
    select: { id: true },
  });
  if (alreadyNotified) return;

  await db.notification.create({
    data: { userId: agentId, type: "ANNUITY_READINESS", payload: { moduleName: trainingModule.title } },
  });
  await sendPushToUser(agentId, {
    title: "You're Annuity-Ready",
    body: `You've completed ${trainingModule.title} — start flagging annuity candidates in your Book of Business.`,
    url: "/book-of-business",
  });
}
