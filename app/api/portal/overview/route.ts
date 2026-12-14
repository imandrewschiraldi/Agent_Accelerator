import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { visibleChannelRoles, ADMIN_MARK_URL, BOT_MARK_URL } from "@/lib/chat";
import { rangeSince } from "@/lib/dashboardRange";
import { getAgencySettings } from "@/lib/agencySettings";
import { resolveOverviewLayout } from "@/lib/overviewWidgets";
import { getOverviewTodo } from "@/lib/overviewTodo";
import { getPromotionStatus } from "@/lib/promotionTracker";
import { generateDemoPolicies } from "@/lib/demoData";
import { personalLifeTrackAP } from "@/lib/hallOfFame";
import { bonusEligibleAP } from "@/lib/carrierBonus";
import { persistencyCohortWindow, computePersistencyPct } from "@/lib/persistency";

const RECENT_MESSAGES = 5;
const RECENT_LESSONS = 5;
const NEW_LESSON_WINDOW_DAYS = 14;

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { id: userId, role } = guard.session.user;

  const lessonSince = new Date(
    Date.now() - NEW_LESSON_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  const yearStart = rangeSince("ytd")!;
  const monthStart = rangeSince("monthly")!;
  const persistencyWindow = persistencyCohortWindow();

  const [
    visibleChannelIds,
    lessons,
    yearIssuedPolicies,
    persistencyCohort,
    settings,
    widgetRows,
    recruitingUser,
    viewer,
    todo,
    promotion,
  ] = await Promise.all([
    db.chatChannel
      .findMany({
        where: {
          archived: false,
          OR: [
            { restricted: false, minRole: { in: visibleChannelRoles(role) } },
            { restricted: true, members: { some: { userId } } },
          ],
        },
        select: { id: true },
      })
      .then((rows) => rows.map((r) => r.id)),
    db.trainingLesson.findMany({
      where: { createdAt: { gte: lessonSince } },
      orderBy: { createdAt: "desc" },
      take: RECENT_LESSONS,
      select: {
        id: true,
        title: true,
        createdAt: true,
        chapter: { select: { module: { select: { title: true } } } },
      },
    }),
    // Personal Life, Personal Annuity, and Bonus Volume (monthly) below
    // were 3 separate queries differing only in a `line`/date-floor filter
    // — all 3 are subsets of "this viewer's own ISSUED policies since the
    // start of the year" (the monthly floor always falls within the same
    // calendar year), so one query covers all of them; the sums are split
    // out in JS below instead.
    db.policy.findMany({
      where: {
        agentId: userId,
        status: "ISSUED",
        issuedAt: { gte: yearStart },
      },
      select: { annualPremium: true, line: true, issuedAt: true, carrier: true },
    }),
    // The 6-month-seasoned cohort for the Bonus card's persistency rate
    // (see lib/persistency.ts) — policies issued 6-12 months ago, which
    // have all had the chance to reach the 6-month mark one way or the
    // other. Includes CHARGEBACK alongside ISSUED (a still-pending
    // SUBMITTED app was never part of this cohort), using each policy's
    // CURRENT status as a proxy for "retained at 6 months" since we don't
    // track exactly when within its life a policy charged back.
    db.policy.findMany({
      where: {
        agentId: userId,
        status: { in: ["ISSUED", "CHARGEBACK"] },
        issuedAt: { gte: persistencyWindow.start, lt: persistencyWindow.end },
      },
      select: { status: true },
    }),
    getAgencySettings(),
    db.overviewWidget.findMany({
      select: { id: true, order: true, enabled: true },
    }),
    role === "ADMIN"
      ? null
      : db.user.findUnique({
          where: { id: userId },
          select: { recruitingRadarEnabled: true },
        }),
    db.user.findUnique({
      where: { id: userId },
      select: { demoModeEnabled: true },
    }),
    getOverviewTodo(userId),
    getPromotionStatus(userId),
  ]);

  // Recruiting Radar is dropped from the layout entirely (not just left
  // disabled) for a viewer without access, same gate as the full feature —
  // otherwise it'd leave an empty grid cell rather than just not being
  // there, since the widget itself only finds out it's forbidden after its
  // own fetch comes back.
  const hasRecruitingAccess =
    role === "ADMIN" || !!recruitingUser?.recruitingRadarEnabled;
  const layout = resolveOverviewLayout(
    new Map(
      widgetRows.map((w) => [w.id, { order: w.order, enabled: w.enabled }]),
    ),
  ).filter((w) => w.id !== "recruitingRadar" || hasRecruitingAccess);

  const messages = visibleChannelIds.length
    ? await db.chatMessage.findMany({
        where: { channelId: { in: visibleChannelIds }, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: RECENT_MESSAGES,
        select: {
          id: true,
          authorId: true,
          body: true,
          authorName: true,
          createdAt: true,
          externalId: true,
          externalAvatarUrl: true,
          channel: { select: { name: true, slug: true } },
          author: { select: { role: true, profileImageUrl: true } },
        },
      })
    : [];

  let personalLifeAP = yearIssuedPolicies
    .filter((p) => p.line === "LIFE")
    .reduce((sum, p) => sum + Number(p.annualPremium), 0);
  let personalAnnuityAP = yearIssuedPolicies
    .filter((p) => p.line === "ANNUITY")
    .reduce((sum, p) => sum + Number(p.annualPremium), 0);
  // Health has no product of its own to sell yet (see lib/products.ts), so
  // this reads 0 until the Product catalog gets a Health entry — not a
  // bug, just nothing has ever been tagged line: HEALTH.
  let personalHealthAP = yearIssuedPolicies
    .filter((p) => p.line === "HEALTH")
    .reduce((sum, p) => sum + Number(p.annualPremium), 0);
  // Bonus Volume is a monthly schedule, not calendar-YTD like President's
  // Club — it resets at the start of every month, so it reads against its
  // own monthly-only issued total rather than the year-to-date figure.
  // Life only ("Based on Monthly Issued Paid Life Volume" per the chart —
  // Health and Annuity production don't earn this bonus at all), weighted
  // by each policy's carrier (see lib/carrierBonus.ts) — the agency's own
  // Monthly Producer Bonus chart only counts carriers on its list, several
  // at less than 100%.
  let monthlyIssuedAP = yearIssuedPolicies
    // issuedAt is nullable in the schema, but every row here already
    // matched `status: "ISSUED"` server-side, so it's always set in
    // practice — the `p.issuedAt &&` guard is just to satisfy the type.
    .filter((p) => p.line === "LIFE" && p.issuedAt && p.issuedAt >= monthStart)
    .reduce((sum, p) => sum + bonusEligibleAP(Number(p.annualPremium), p.carrier), 0);
  let persistencyPct = computePersistencyPct(persistencyCohort);

  // Demo Mode: same per-viewer, read-time-only overlay every other page
  // applies (nothing written back, no other viewer's numbers touched) —
  // President's Club's tracks and Bonus Volume all swap to fake production
  // instead of the viewer's own real (often near-empty) rows.
  if (viewer?.demoModeEnabled) {
    const demoPolicies = generateDemoPolicies();
    const demoIssuedSince = (since: Date) =>
      demoPolicies.filter(
        (p) => p.status === "ISSUED" && p.issuedAt && p.issuedAt >= since,
      );

    const demoYearIssued = demoIssuedSince(yearStart);
    personalLifeAP = demoYearIssued
      .filter((p) => p.product !== "Annuities")
      .reduce((sum, p) => sum + p.annualPremium, 0);
    personalAnnuityAP = demoYearIssued
      .filter((p) => p.product === "Annuities")
      .reduce((sum, p) => sum + p.annualPremium, 0);
    // Same reason as the real figure above: no demo product maps to
    // Health yet either.
    personalHealthAP = 0;
    monthlyIssuedAP = demoIssuedSince(monthStart)
      .filter((p) => p.product !== "Annuities")
      .reduce((sum, p) => sum + bonusEligibleAP(p.annualPremium, p.carrier), 0);
    // A representative "doing great" figure rather than a fully modeled
    // fake 6-12-month cohort — Demo Mode is a sales/onboarding showcase,
    // not a test of the persistency math itself.
    persistencyPct = 92;
  }

  return NextResponse.json({
    messages: messages.map((m) => {
      // "Test Agent" is a leftover demo account's denormalised name from
      // before it was cleaned up — relabelled the same way an admin's own
      // name is on the Team Chat page, rather than shown as a real agent.
      const isAdmin =
        m.author?.role === "ADMIN" || m.authorName === "Test Agent";
      // A bridged post (GroupMe) is authorId-null too, but it's a real
      // person, not the in-app Sales Bot — same distinction the full Team
      // Chat page's own shape() makes. A bridged sender with no avatar of
      // their own gets null here, same as any other photo-less sender, so
      // the client falls back to initials instead of the Sales Bot mark.
      const isBridged = m.externalId !== null;
      const isSystem = m.authorId === null && !isBridged;
      return {
        id: m.id,
        body: m.body,
        authorName: isAdmin ? "Admin" : m.authorName,
        // Admin and system (Sales Bot) posts speak for the agency, not a
        // person — a fixed company mark, never whichever personal photo
        // the admin account happens to have set, same override the full
        // Team Chat page applies.
        authorProfileImageUrl: isAdmin
          ? ADMIN_MARK_URL
          : m.externalAvatarUrl
            ? m.externalAvatarUrl
            : isSystem
              ? BOT_MARK_URL
              : (m.author?.profileImageUrl ?? null),
        createdAt: m.createdAt,
        channelName: m.channel.name,
        channelSlug: m.channel.slug,
      };
    }),
    newLessons: lessons.map((l) => ({
      id: l.id,
      title: l.title,
      moduleTitle: l.chapter.module.title,
      createdAt: l.createdAt,
    })),
    overviewSubtitle: {
      text: settings.overviewSubtitleText,
      color: settings.overviewSubtitleColor,
      bold: settings.overviewSubtitleBold,
    },
    todo,
    hallOfFame: {
      personal: {
        issuedAP: personalLifeTrackAP(personalLifeAP, personalAnnuityAP),
        targetAP: Number(settings.hallOfFameTargetAP),
      },
      health: {
        issuedAP: personalHealthAP,
        targetAP: Number(settings.hallOfFameHealthTargetAP),
      },
      annuity: {
        issuedAP: personalAnnuityAP,
        targetAP: Number(settings.hallOfFameAnnuityTargetAP),
      },
    },
    bonusVolume: {
      issuedAP: monthlyIssuedAP,
      persistencyPct,
    },
    promotion,
    layout,
  });
}
