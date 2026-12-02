import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashIntakeToken } from "@/lib/clientIntakeLink";
import { sendPushToUser } from "@/lib/push";
import {
  routingNumberError,
  accountNumberError,
  ssnError,
  driversLicenseNumberError,
  driversLicenseStateError,
  emailFormatError,
  phoneFormatError,
} from "@/lib/secureIntakeFields";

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
  const link = await db.clientIntakeLink.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      leadId: true,
      usedAt: true,
      expiresAt: true,
      lead: { select: { firstName: true, lastName: true, assignedAgentId: true } },
    },
  });
  if (!link || link.usedAt || link.expiresAt < new Date()) {
    return NextResponse.json({ error: "This secure link is invalid, already used, or has expired." }, { status: 400 });
  }

  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const contact = {
    firstName: clean((body as Record<string, unknown>).firstName),
    lastName: clean((body as Record<string, unknown>).lastName),
    email: clean((body as Record<string, unknown>).email),
    phone: clean((body as Record<string, unknown>).phone),
  };
  const golden = {
    bankName: clean((body as Record<string, unknown>).bankName),
    bankRoutingNumber: clean((body as Record<string, unknown>).bankRoutingNumber),
    bankAccountNumber: clean((body as Record<string, unknown>).bankAccountNumber),
    ssn: clean((body as Record<string, unknown>).ssn),
    driversLicenseNumber: clean((body as Record<string, unknown>).driversLicenseNumber),
    driversLicenseState: clean((body as Record<string, unknown>).driversLicenseState),
  };

  if (!contact.firstName || !contact.lastName) {
    return NextResponse.json({ error: "First and last name are required." }, { status: 400 });
  }
  if (Object.values(golden).every((v) => v === null)) {
    return NextResponse.json({ error: "Please fill in at least one field." }, { status: 400 });
  }

  // Same format rules the client-side form already checks — re-verified
  // here since this endpoint is unauthenticated and the client-side check
  // alone is trivially bypassable.
  const fieldError =
    (contact.email && emailFormatError(contact.email)) ||
    (contact.phone && phoneFormatError(contact.phone)) ||
    (golden.bankRoutingNumber && routingNumberError(golden.bankRoutingNumber)) ||
    (golden.bankAccountNumber && accountNumberError(golden.bankAccountNumber)) ||
    (golden.ssn && ssnError(golden.ssn)) ||
    (golden.driversLicenseNumber && driversLicenseNumberError(golden.driversLicenseNumber)) ||
    (golden.driversLicenseState && driversLicenseStateError(golden.driversLicenseState));
  if (fieldError) {
    return NextResponse.json({ error: fieldError }, { status: 400 });
  }

  // Only ever set a field the client actually submitted — a field left
  // blank here keeps whatever the agent may already have on file rather
  // than overwriting it with null. Contact fields are required above, so
  // they're always included.
  const data: Record<string, string> = { firstName: contact.firstName, lastName: contact.lastName };
  if (contact.email) data.email = contact.email;
  if (contact.phone) data.phone = contact.phone;
  for (const [key, value] of Object.entries(golden)) {
    if (value !== null) data[key] = value;
  }
  if (golden.driversLicenseState) data.driversLicenseState = golden.driversLicenseState.toUpperCase();

  await db.$transaction([
    db.lead.update({ where: { id: link.leadId }, data }),
    db.clientIntakeLink.update({ where: { id: link.id }, data: { usedAt: new Date() } }),
  ]);

  if (link.lead.assignedAgentId) {
    const clientName = `${contact.firstName} ${contact.lastName}`.trim();
    await db.notification.create({
      data: {
        userId: link.lead.assignedAgentId,
        type: "CLIENT_INFO_SUBMITTED",
        payload: { clientName, leadId: link.leadId },
      },
    });
    await sendPushToUser(link.lead.assignedAgentId, {
      title: "Secure Info Received",
      body: `${clientName} just submitted their secure info — check their Client Suitability Sheet.`,
      url: `/agent/leads/${link.leadId}`,
    });
  }

  return NextResponse.json({ ok: true });
}
