import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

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
