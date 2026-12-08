import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";

/** Opens a vault document through a 60-second signed URL. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const { data: doc } = await s.supabase.from("documents").select("storage_path, file_name").eq("id", id).maybeSingle();
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data, error } = await adminDb()
    .storage.from("documents")
    .createSignedUrl(doc.storage_path as string, 60, { download: doc.file_name as string });
  if (error || !data) return NextResponse.json({ error: error?.message ?? "unavailable" }, { status: 502 });
  return NextResponse.redirect(data.signedUrl);
}
