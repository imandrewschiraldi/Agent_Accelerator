import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { isValidHexColor } from "@/lib/brandingColor";

async function requireManager(managerId: string) {
  const manager = await db.user.findUnique({
    where: { id: managerId },
    select: { id: true, role: true },
  });
  if (!manager || manager.role !== "MANAGER") {
    return null;
  }
  return manager;
}

/** Upserts the one ManagerBranding row for this manager — either field can
 *  be sent alone (e.g. the logo-upload flow only ever sends logoUrl, a
 *  separate save from the color picker), and either can be explicitly
 *  nulled out to clear just that one half of the branding while leaving
 *  the other in place. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ managerId: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { managerId } = await params;
  if (!(await requireManager(managerId))) {
    return NextResponse.json({ error: "Not a manager account." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { logoUrl, accentColor } = body as {
    logoUrl?: string | null;
    accentColor?: string | null;
  };

  if (accentColor !== undefined && accentColor !== null && !isValidHexColor(accentColor)) {
    return NextResponse.json({ error: "accentColor must be a 6-digit hex color." }, { status: 400 });
  }

  const branding = await db.managerBranding.upsert({
    where: { managerId },
    create: {
      managerId,
      logoUrl: logoUrl ?? null,
      accentColor: accentColor ?? null,
    },
    update: {
      ...(logoUrl !== undefined && { logoUrl }),
      ...(accentColor !== undefined && { accentColor }),
    },
    select: { logoUrl: true, accentColor: true },
  });

  return NextResponse.json({ branding });
}

/** Fully clears a manager's branding — their own view and their whole
 *  downline go back to the stock Tier 1 Financial look (or to whichever
 *  ancestor manager's branding is next up the chain, if any). */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ managerId: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { managerId } = await params;

  await db.managerBranding.deleteMany({ where: { managerId } });

  return NextResponse.json({ ok: true });
}
