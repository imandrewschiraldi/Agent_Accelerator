import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

function parseExpiration(raw: string | null | undefined): { value: Date | null | undefined; error?: string } {
  if (raw === undefined) return { value: undefined };
  if (raw === null || raw === "") return { value: null };
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return { value: undefined, error: "Invalid expiration date" };
  return { value: date };
}

/** Admin edit of any agent's License/E&O/AML expiration dates — same field
 *  semantics as the agent's own PATCH /api/profile, just scoped to any
 *  user rather than the signed-in one. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const body = await req.json().catch(() => null);
  const { licenseExpiresAt, eoExpiresAt, amlExpiresAt } = (body ?? {}) as {
    licenseExpiresAt?: string | null;
    eoExpiresAt?: string | null;
    amlExpiresAt?: string | null;
  };

  const parsedLicense = parseExpiration(licenseExpiresAt);
  const parsedEo = parseExpiration(eoExpiresAt);
  const parsedAml = parseExpiration(amlExpiresAt);
  const expirationError = parsedLicense.error ?? parsedEo.error ?? parsedAml.error;
  if (expirationError) {
    return NextResponse.json({ error: expirationError }, { status: 400 });
  }

  const user = await db.user.update({
    where: { id, role: { in: ["AGENT", "MANAGER", "ADMIN"] } },
    data: {
      ...(parsedLicense.value !== undefined ? { licenseExpiresAt: parsedLicense.value } : {}),
      ...(parsedEo.value !== undefined ? { eoExpiresAt: parsedEo.value } : {}),
      ...(parsedAml.value !== undefined ? { amlExpiresAt: parsedAml.value } : {}),
    },
    select: { id: true, licenseExpiresAt: true, eoExpiresAt: true, amlExpiresAt: true },
  });

  return NextResponse.json({ user });
}
