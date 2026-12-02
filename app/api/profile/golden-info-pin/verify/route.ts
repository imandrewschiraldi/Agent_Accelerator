import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Checks a 4-digit PIN against the signed-in agent's own Golden Info PIN —
 *  called each time they want to unlock that section on a lead's Client
 *  Suitability Sheet. Doesn't reveal or change anything else; just a yes/no. */
export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const { pin } = (body ?? {}) as { pin?: string };
  if (!pin) return NextResponse.json({ ok: false }, { status: 400 });

  const user = await db.user.findUnique({ where: { id: guard.session.user.id }, select: { goldenInfoPinHash: true } });
  if (!user?.goldenInfoPinHash) return NextResponse.json({ ok: true });

  const ok = await bcrypt.compare(pin, user.goldenInfoPinHash);
  return NextResponse.json({ ok });
}
