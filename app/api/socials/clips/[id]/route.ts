import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { deleteClip } from "@/lib/socials/clips";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { id } = await params;
  await deleteClip(guard.session.user.id, id);
  return NextResponse.json({ ok: true });
}
