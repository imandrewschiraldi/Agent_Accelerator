import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function GET() {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const campaigns = await db.campaign.findMany({
    where: { agentId: auth.session.user.id },
    include: {
      steps: { orderBy: { stepOrder: "asc" } },
      list: { select: { name: true } },
      _count: { select: { enrollments: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ campaigns });
}

type StepInput = {
  dayOffset: number;
  phonePriority: number;
  messageTemplate: string;
  variants?: string[];
  useAi?: boolean;
};

export async function POST(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const agentId = auth.session.user.id;

  const body = await req.json().catch(() => null);
  const name = body?.name as string | undefined;
  const sourceType = body?.sourceType as "LIST" | "LIVE_SHEET" | undefined;
  const steps = body?.steps as StepInput[] | undefined;
  if (!name?.trim() || !sourceType || !Array.isArray(steps) || steps.length === 0) {
    return NextResponse.json({ error: "name, sourceType, and at least one step are required" }, { status: 400 });
  }
  if (sourceType === "LIST" && !body?.listId) {
    return NextResponse.json({ error: "listId is required for a LIST campaign" }, { status: 400 });
  }

  const campaign = await db.$transaction(async (tx) => {
    // Only one LIVE_SHEET campaign per agent can be isMain — unset the
    // agent's previous one in the same transaction (see Campaign.isMain's
    // own doc comment; there's no DB-level partial-unique-index for this).
    if (sourceType === "LIVE_SHEET" && body?.isMain) {
      await tx.campaign.updateMany({
        where: { agentId, sourceType: "LIVE_SHEET", isMain: true },
        data: { isMain: false },
      });
    }

    return tx.campaign.create({
      data: {
        agentId,
        name: name.trim(),
        sourceType,
        listId: sourceType === "LIST" ? (body.listId as string) : null,
        isMain: sourceType === "LIVE_SHEET" ? Boolean(body?.isMain) : false,
        sendStartHour: body?.sendStartHour ?? 10,
        sendEndHour: body?.sendEndHour ?? 19,
        sendDays: body?.sendDays ?? [1, 2, 3, 4, 5],
        aiReplies: body?.aiReplies ?? true,
        steps: {
          create: steps.map((s, i) => ({
            stepOrder: i + 1,
            dayOffset: s.dayOffset,
            phonePriority: s.phonePriority,
            messageTemplate: s.messageTemplate,
            variants: s.variants ?? [],
            useAi: s.useAi ?? false,
          })),
        },
      },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
  });

  return NextResponse.json({ campaign });
}
