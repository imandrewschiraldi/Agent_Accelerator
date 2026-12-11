import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const campaign = await db.campaign.findFirst({
    where: { id, agentId: auth.session.user.id },
    include: { steps: { orderBy: { stepOrder: "asc" } }, list: { select: { name: true } } },
  });
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ campaign });
}

type StepInput = {
  dayOffset: number;
  phonePriority: number;
  messageTemplate: string;
  variants?: string[];
  useAi?: boolean;
};

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const agentId = auth.session.user.id;

  const existing = await db.campaign.findFirst({ where: { id, agentId } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const steps = body.steps as StepInput[] | undefined;

  const campaign = await db.$transaction(async (tx) => {
    if (existing.sourceType === "LIVE_SHEET" && body.isMain === true) {
      await tx.campaign.updateMany({
        where: { agentId, sourceType: "LIVE_SHEET", isMain: true, id: { not: id } },
        data: { isMain: false },
      });
    }

    if (steps) {
      await tx.campaignStep.deleteMany({ where: { campaignId: id } });
    }

    return tx.campaign.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.sendStartHour !== undefined ? { sendStartHour: body.sendStartHour } : {}),
        ...(body.sendEndHour !== undefined ? { sendEndHour: body.sendEndHour } : {}),
        ...(body.sendDays ? { sendDays: body.sendDays } : {}),
        ...(body.aiReplies !== undefined ? { aiReplies: body.aiReplies } : {}),
        ...(existing.sourceType === "LIVE_SHEET" && body.isMain !== undefined
          ? { isMain: body.isMain }
          : {}),
        ...(steps
          ? {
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
            }
          : {}),
      },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });
  });

  return NextResponse.json({ campaign });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const existing = await db.campaign.findFirst({ where: { id, agentId: auth.session.user.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.status !== "DRAFT") {
    return NextResponse.json({ error: "Only a draft campaign can be deleted" }, { status: 400 });
  }

  await db.campaign.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
