import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Inbox list — every contact this agent has texted or heard from at
 *  least once, most recently active first, with just enough of the last
 *  message to render a thread-list row. */
export async function GET(req: NextRequest) {
  const auth = await requireAnyRole();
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
    },
    orderBy: [{ lastInboundAt: "desc" }, { lastOutboundAt: "desc" }],
    take: 100,
  });

  return NextResponse.json({
    threads: contacts.map((c) => ({
      contactId: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      sentimentTag: c.sentimentTag,
      textingStatus: c.textingStatus,
      aiPaused: c.aiPaused,
      lastMessage: c.communications[0] ?? null,
      awaitingReply: Boolean(
        c.lastInboundAt && (!c.lastOutboundAt || c.lastInboundAt > c.lastOutboundAt),
      ),
    })),
  });
}
