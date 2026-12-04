import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { getQuickLinks } from "@/lib/quickLinks";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const links = await getQuickLinks();
  return NextResponse.json({ links });
}
