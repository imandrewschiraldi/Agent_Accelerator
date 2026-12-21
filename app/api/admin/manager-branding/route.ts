import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Every MANAGER-role user, with their existing branding (if any) merged
 *  in — the admin panel's source list. Only MANAGER accounts are offered
 *  here: branding is resolved for an agent by walking up to the nearest
 *  branded manager above them (see lib/branding.ts), not by giving agents
 *  their own row, so there's nothing to list or set for them directly. */
export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const managers = await db.user.findMany({
    where: { role: "MANAGER" },
    select: {
      id: true,
      name: true,
      email: true,
      managerBranding: { select: { logoUrl: true, accentColor: true } },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    managers: managers.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      logoUrl: m.managerBranding?.logoUrl ?? null,
      accentColor: m.managerBranding?.accentColor ?? null,
    })),
  });
}
