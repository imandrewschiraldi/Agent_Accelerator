import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashIntakeToken } from "@/lib/clientIntakeLink";

// Public, unauthenticated — a client reaches this only by holding the exact
// single-use link an agent sent them (see lib/clientIntakeLink.ts). Writes
// go straight into the same plain Lead columns the Client Suitability
// Sheet's "Golden Info" section already reads/writes (no separate
// encryption layer — same storage, same visibility to the agent).
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const tokenHash = hashIntakeToken(token);
  const link = await db.clientIntakeLink.findUnique({ where: { tokenHash } });
  if (!link || link.usedAt || link.expiresAt < new Date()) {
    return NextResponse.json({ error: "This secure link is invalid, already used, or has expired." }, { status: 400 });
  }

  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const fields = {
    bankName: clean((body as Record<string, unknown>).bankName),
    bankRoutingNumber: clean((body as Record<string, unknown>).bankRoutingNumber),
    bankAccountNumber: clean((body as Record<string, unknown>).bankAccountNumber),
    ssn: clean((body as Record<string, unknown>).ssn),
    driversLicenseNumber: clean((body as Record<string, unknown>).driversLicenseNumber),
    driversLicenseState: clean((body as Record<string, unknown>).driversLicenseState),
  };

  if (Object.values(fields).every((v) => v === null)) {
    return NextResponse.json({ error: "Please fill in at least one field." }, { status: 400 });
  }

  // Only ever set a field the client actually submitted — a field left
  // blank here keeps whatever the agent may already have on file rather
  // than overwriting it with null.
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null) data[key] = value;
  }

  await db.$transaction([
    db.lead.update({ where: { id: link.leadId }, data }),
    db.clientIntakeLink.update({ where: { id: link.id }, data: { usedAt: new Date() } }),
  ]);

  return NextResponse.json({ ok: true });
}
