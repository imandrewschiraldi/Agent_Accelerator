import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const PIN_PATTERN = /^\d{4}$/;

/** Sets or changes the signed-in agent's Golden Info PIN — gated on their
 *  account password (not the PIN itself) so a forgotten PIN is never a
 *  lockout: they can always re-prove it's them with the password they're
 *  already using to be signed in. */
export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const { accountPassword, newPin } = (body ?? {}) as { accountPassword?: string; newPin?: string };

  if (!accountPassword || !newPin || !PIN_PATTERN.test(newPin)) {
    return NextResponse.json({ error: "Your account password and a 4-digit PIN are required." }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { id: guard.session.user.id }, select: { passwordHash: true } });
  if (!user?.passwordHash || !(await bcrypt.compare(accountPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Your account password is incorrect." }, { status: 400 });
  }

  const goldenInfoPinHash = await bcrypt.hash(newPin, 10);
  await db.user.update({ where: { id: guard.session.user.id }, data: { goldenInfoPinHash } });

  return NextResponse.json({ ok: true });
}

/** Removes the Golden Info PIN lock entirely — same account-password gate
 *  as setting one, so only the signed-in agent themselves can turn it off. */
export async function DELETE(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const { accountPassword } = (body ?? {}) as { accountPassword?: string };

  if (!accountPassword) {
    return NextResponse.json({ error: "Your account password is required." }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { id: guard.session.user.id }, select: { passwordHash: true } });
  if (!user?.passwordHash || !(await bcrypt.compare(accountPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Your account password is incorrect." }, { status: 400 });
  }

  await db.user.update({ where: { id: guard.session.user.id }, data: { goldenInfoPinHash: null } });

  return NextResponse.json({ ok: true });
}
