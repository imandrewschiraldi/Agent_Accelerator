import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Inbox list — every contact this agent has texted or heard from at
 *  least once, most recently active first, with just enough of the last
 *  message to render a thread-list row. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const agentId = auth.session.user.id;

  const { searchParams } = new URL(req.url);
  const filter = searchParams.get("filter"); // "needs_human" | null

  const contacts = await db.contact.findMany({
    where: {
      agentId,
      communications: { some: {} },
      ...(filter === "needs_human" ? { aiPaused: true } : {}),
    },
    include: {
      communications: { orderBy: { createdAt: "desc" }, take: 1 },
      phones: { orderBy: { priority: "asc" }, take: 1 },
    },
    orderBy: [{ lastInboundAt: "desc" }, { lastOutboundAt: "desc" }],
    take: 100,
  });

  return NextResponse.json({
    threads: contacts.map((c) => ({
      contactId: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      phone: c.phones[0]?.phoneE164 ?? null,
      state: c.state,
      sentimentTag: c.sentimentTag,
      textingStatus: c.textingStatus,
      aiPaused: c.aiPaused,
      hasLead: c.leadId !== null,
      lastMessage: c.communications[0] ?? null,
      awaitingReply: Boolean(
        c.lastInboundAt && (!c.lastOutboundAt || c.lastInboundAt > c.lastOutboundAt),
      ),
    })),
  });
}
