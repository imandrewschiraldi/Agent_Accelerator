import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Marks a quote used the moment an agent copies it or sends it to
 * Composer — not just when the daily auto-scheduler (quoteScheduler.ts)
 * actually posts one itself. Without this, a quote an agent already used
 * by hand stayed "available" and could be picked again later, by the
 * agent or the scheduler. socialPostId stays null here (unlike the
 * scheduler's own update) since clicking Copy/Use doesn't create a real
 * SocialPost — Composer still needs to be submitted for that. */
export async function PATCH(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const quote = await db.quoteBankItem.findUnique({ where: { id } });
  if (!quote) return NextResponse.json({ error: "Quote not found." }, { status: 404 });

  const updated = await db.quoteBankItem.update({ where: { id }, data: { usedAt: new Date() } });
  return NextResponse.json({ item: updated });
}
