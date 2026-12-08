import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_WRITING_NUMBER_LENGTH = 30;

/** Writing numbers have no universal format — unlike a bank routing
 *  number, every carrier assigns its own, some purely numeric, some
 *  alphanumeric, varying length. Only a loose sanity check applies. */
function writingNumberError(value: string): string | null {
  if (!value) return "A writing number is required.";
  if (value.length > MAX_WRITING_NUMBER_LENGTH) return "That's too long for a writing number.";
  if (!/^[A-Za-z0-9-]+$/.test(value)) return "Writing numbers are letters, numbers, and hyphens only.";
  return null;
}

/** The signed-in agent's own carrier writing (producer) numbers — personal
 *  data they enter themselves (Profile page), never admin-set. Powers both
 *  the Profile page's own list and the Overview page's carrier logo
 *  widget. */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const entries = await db.agentCarrierWritingNumber.findMany({
    where: { userId: guard.session.user.id },
    orderBy: { carrier: { name: "asc" } },
    select: { id: true, writingNumber: true, wholesaler: true, carrier: { select: { id: true, name: true } } },
  });

  return NextResponse.json({ entries });
}

/** Upserts one (carrierId, writingNumber) pair for the signed-in agent —
 *  picking the same carrier again just replaces its writing number rather
 *  than erroring or creating a duplicate row. */
export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const { carrierId, writingNumber, wholesaler } = (body ?? {}) as {
    carrierId?: string;
    writingNumber?: string;
    wholesaler?: string | null;
  };

  if (!carrierId) return NextResponse.json({ error: "Pick a carrier." }, { status: 400 });
  const cleaned = writingNumber?.trim() ?? "";
  const cleanedWholesaler = wholesaler?.trim() || null;

  const error = writingNumberError(cleaned);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const carrier = await db.carrier.findUnique({ where: { id: carrierId }, select: { id: true } });
  if (!carrier) return NextResponse.json({ error: "Carrier not found." }, { status: 404 });

  const entry = await db.agentCarrierWritingNumber.upsert({
    where: { userId_carrierId: { userId: guard.session.user.id, carrierId } },
    create: { userId: guard.session.user.id, carrierId, writingNumber: cleaned, wholesaler: cleanedWholesaler },
    update: { writingNumber: cleaned, wholesaler: cleanedWholesaler },
    select: { id: true, writingNumber: true, wholesaler: true, carrier: { select: { id: true, name: true } } },
  });

  return NextResponse.json({ entry }, { status: 201 });
}
