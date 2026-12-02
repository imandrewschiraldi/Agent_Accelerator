import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { routingNumberError } from "@/lib/secureIntakeFields";

/** The signed-in agent's own carrier routing numbers — personal data they
 *  enter themselves (Profile page), never admin-set. Powers both the
 *  Profile page's own list and the Overview page's carrier logo widget. */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const entries = await db.agentCarrierRoutingNumber.findMany({
    where: { userId: guard.session.user.id },
    orderBy: { carrier: { name: "asc" } },
    select: { id: true, routingNumber: true, carrier: { select: { id: true, name: true } } },
  });

  return NextResponse.json({ entries });
}

/** Upserts one (carrierId, routingNumber) pair for the signed-in agent —
 *  picking the same carrier again just replaces its routing number rather
 *  than erroring or creating a duplicate row. */
export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const { carrierId, routingNumber } = (body ?? {}) as { carrierId?: string; routingNumber?: string };

  if (!carrierId) return NextResponse.json({ error: "Pick a carrier." }, { status: 400 });
  const cleaned = routingNumber?.trim();
  if (!cleaned) return NextResponse.json({ error: "A routing number is required." }, { status: 400 });

  const error = routingNumberError(cleaned);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const carrier = await db.carrier.findUnique({ where: { id: carrierId }, select: { id: true } });
  if (!carrier) return NextResponse.json({ error: "Carrier not found." }, { status: 404 });

  const entry = await db.agentCarrierRoutingNumber.upsert({
    where: { userId_carrierId: { userId: guard.session.user.id, carrierId } },
    create: { userId: guard.session.user.id, carrierId, routingNumber: cleaned },
    update: { routingNumber: cleaned },
    select: { id: true, routingNumber: true, carrier: { select: { id: true, name: true } } },
  });

  return NextResponse.json({ entry }, { status: 201 });
}
