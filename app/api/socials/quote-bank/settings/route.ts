import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireAnyRole } from "@/lib/apiAuth";
import { getAgencySettings, setQuoteAutoPostEnabled } from "@/lib/agencySettings";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const settings = await getAgencySettings();
  return NextResponse.json({ quoteAutoPostEnabled: settings.quoteAutoPostEnabled });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await request.json().catch(() => null);
  if (typeof body?.quoteAutoPostEnabled !== "boolean") {
    return NextResponse.json({ error: "quoteAutoPostEnabled must be a boolean." }, { status: 400 });
  }

  const settings = await setQuoteAutoPostEnabled(body.quoteAutoPostEnabled);
  return NextResponse.json({ quoteAutoPostEnabled: settings.quoteAutoPostEnabled });
}
