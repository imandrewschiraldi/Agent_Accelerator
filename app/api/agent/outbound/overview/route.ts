import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

// Overview is the one outbound/* endpoint any signed-in role can call now
// (the real operator tools — Inbox, Leads, Campaigns, AI Agents, Manage —
// stay requireAdmin-gated). Stats are always scoped to the caller's own
// agentId, same query either way, so a non-admin viewer just sees their
// own (currently empty, until outbound is opened up further) contacts and
// campaigns rather than someone else's.
export async function GET() {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const agentId = auth.session.user.id;
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    totalContacts,
    activeCampaigns,
    repliesLast24h,
    appointmentsUpcoming,
    needsHumanCount,
    sentSentLast24h,
    campaigns,
  ] = await Promise.all([
    db.contact.count({ where: { agentId } }),
    db.campaign.count({ where: { agentId, status: "RUNNING" } }),
    db.communication.count({
      where: { direction: "INBOUND", contact: { agentId }, createdAt: { gte: since24h } },
    }),
    db.calendarEvent.count({
      where: { ownerId: agentId, contactId: { not: null }, startAt: { gte: new Date() } },
    }),
    db.contact.count({ where: { agentId, aiPaused: true } }),
    db.communication.count({
      where: { direction: "OUTBOUND", contact: { agentId }, createdAt: { gte: since24h } },
    }),
    db.campaign.findMany({
      where: { agentId, status: "RUNNING" },
      select: {
        id: true,
        name: true,
        sourceType: true,
        _count: { select: { enrollments: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  return NextResponse.json({
    totalContacts,
    activeCampaigns,
    repliesLast24h,
    sentLast24h: sentSentLast24h,
    appointmentsUpcoming,
    needsHumanCount,
    campaigns,
  });
}
