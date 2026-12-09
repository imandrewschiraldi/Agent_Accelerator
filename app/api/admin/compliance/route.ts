import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Every agent's compliance record (license/E&O/AML expiration dates +
 *  carrier writing numbers) for the admin compliance audit page. */
export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const users = await db.user.findMany({
    where: { role: { in: ["AGENT", "MANAGER", "ADMIN"] }, active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      licenseExpiresAt: true,
      eoExpiresAt: true,
      amlExpiresAt: true,
      carrierWritingNumbers: {
        select: { id: true, writingNumber: true, wholesaler: true, carrier: { select: { name: true } } },
      },
    },
  });

  return NextResponse.json({ users });
}
