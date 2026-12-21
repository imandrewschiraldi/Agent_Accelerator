import { differenceInCalendarDays } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { notifyAllAdmins } from "@/lib/adminNotify";
import { F90_TOTAL_STEPS } from "@/lib/f90Content";

// Exact-day matches (not >=) so a once-daily cron fires each nudge/warning
// exactly once per agent per milestone, instead of every day from that
// point forward — same reasoning as lib/annualReview.ts's own "safe to run
// more than once a day" guarantee, just via a day-count match instead of a
// state transition.
const ONBOARDING_NUDGE_DAYS = [7, 14];
const EXPIRATION_WARNING_DAYS_OUT = 30;
const F90_STALL_DAYS = 3; // 72 hours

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
 *  agent (and admin, so compliance is tracked agency-wide, not just by the
 *  agent themselves) once so there's time to renew before it actually
 *  lapses. Separately, the day it actually expires, both get a distinct
 *  "now out of compliance" alert — a firmer signal than the heads-up. */
export async function runComplianceExpirationWarnings(now: Date = new Date()) {
  const users = await db.user.findMany({
    where: {
      active: true,
      OR: [{ licenseExpiresAt: { not: null } }, { eoExpiresAt: { not: null } }, { amlExpiresAt: { not: null } }],
    },
    select: { id: true, name: true, licenseExpiresAt: true, eoExpiresAt: true, amlExpiresAt: true },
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

      if (daysOut === EXPIRATION_WARNING_DAYS_OUT) {
        await db.notification.create({
          data: { userId: user.id, type: "COMPLIANCE_EXPIRING", payload: { docType, expiresAt: expiresAt.toISOString() } },
        });
        await sendPushToUser(user.id, {
          title: `${docType} Expiring Soon`,
          body: `Your ${docType} expires on ${expiresAt.toLocaleDateString()} — renew it to stay compliant.`,
          url: "/profile",
        });
        await notifyAllAdmins(
          "COMPLIANCE_EXPIRING",
          { docType, expiresAt: expiresAt.toISOString(), agentName: user.name },
          {
            title: `${docType} Expiring Soon`,
            body: `${user.name}'s ${docType} expires on ${expiresAt.toLocaleDateString()}.`,
            url: "/admin/agency-settings?tab=compliance",
          },
        );
        sent++;
      } else if (daysOut === 0) {
        await db.notification.create({
          data: { userId: user.id, type: "COMPLIANCE_EXPIRING", payload: { docType, expiresAt: expiresAt.toISOString(), expired: true } },
        });
        await sendPushToUser(user.id, {
          title: `${docType} Has Expired`,
          body: `Your ${docType} expired today — you're out of compliance until it's renewed.`,
          url: "/profile",
        });
        await notifyAllAdmins(
          "COMPLIANCE_EXPIRING",
          { docType, expiresAt: expiresAt.toISOString(), agentName: user.name, expired: true },
          { title: `${docType} Expired`, body: `${user.name}'s ${docType} expired today — now out of compliance.`, url: "/admin/agency-settings?tab=compliance" },
        );
        sent++;
      }
    }
  }
  return { sent };
}

/** Nudges an enrolled-but-not-finished F90 agent who hasn't checked off a
 *  new step in 72+ hours — measured from f90LastStepCompletedAt, falling
 *  back to f90EnrolledAt for someone who's never completed a single step.
 *  Repeats every 3 days of continued inactivity (not just once) so a
 *  genuinely stalled agent keeps getting nudged, but not daily. */
const F90_MANAGER_ESCALATION_DAYS = 7;

export async function runF90StalledOnboardingNudge(now: Date = new Date()) {
  const candidates = await db.user.findMany({
    where: { f90EnrolledAt: { not: null }, active: true },
    select: { id: true, name: true, managerId: true, f90EnrolledAt: true, f90LastStepCompletedAt: true, f90CompletedSteps: true },
  });

  let sent = 0;
  for (const user of candidates) {
    if (user.f90CompletedSteps.length >= F90_TOTAL_STEPS) continue; // already finished

    const lastActivity = user.f90LastStepCompletedAt ?? user.f90EnrolledAt!;
    const daysStalled = differenceInCalendarDays(now, lastActivity);
    if (daysStalled <= 0) continue;

    if (daysStalled % F90_STALL_DAYS === 0) {
      await db.notification.create({
        data: { userId: user.id, type: "F90_STALLED", payload: { day: daysStalled } },
      });
      await sendPushToUser(user.id, {
        title: "Pick Up Your First 90 Days",
        body: `No onboarding progress in ${daysStalled}+ days — pick up where you left off.`,
        url: "/f90",
      });
      sent++;
    }

    // A secondary heads-up to the manager once the stall passes a week —
    // repeats weekly (14, 21, ...) for as long as it stays stalled, so a
    // manager isn't left thinking a one-time alert means it's handled.
    if (user.managerId && daysStalled >= F90_MANAGER_ESCALATION_DAYS && daysStalled % F90_MANAGER_ESCALATION_DAYS === 0) {
      await db.notification.create({
        data: {
          userId: user.managerId,
          type: "F90_STALLED",
          payload: { day: daysStalled, agentName: user.name },
        },
      });
      await sendPushToUser(user.managerId, {
        title: "F90 Recruit Stalled",
        body: `${user.name} has had no First 90 Days onboarding progress in ${daysStalled}+ days.`,
        url: "/hierarchy",
      });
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
