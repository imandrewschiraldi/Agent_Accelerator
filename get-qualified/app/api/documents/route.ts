import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { agentOrNull } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { DOC_CATEGORIES, type DocCategory } from "@/lib/stages";
import { touchDeal } from "@/lib/deals";

export const maxDuration = 60;

/** Document vault upload. Files go to the private "documents" bucket. */
export async function POST(request: Request) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const form = await request.formData();
  const contactId = String(form.get("contact_id") ?? "");
  const category = String(form.get("category") ?? "other") as DocCategory;
  if (!DOC_CATEGORIES.includes(category)) return NextResponse.json({ error: "Bad category" }, { status: 400 });

  // RLS: the caller must be able to see the contact.
  const { data: contact } = await s.supabase.from("contacts").select("id, org_id, agent_id").eq("id", contactId).maybeSingle();
  if (!contact) return NextResponse.json({ error: "Contact not found" }, { status: 404 });
  const { data: deal } = await s.supabase
    .from("deals")
    .select("id")
    .eq("contact_id", contactId)
    .not("stage", "in", "(funded,dead)")
    .maybeSingle();

  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return NextResponse.json({ error: "No files" }, { status: 400 });
  const db = adminDb();
  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: `${file.name} is over 25 MB` }, { status: 400 });
    const safe = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120);
    const path = `${contact.org_id}/${contact.id}/${randomUUID()}-${safe}`;
    const { error } = await db.storage.from("documents").upload(path, await file.arrayBuffer(), {
      contentType: file.type || "application/octet-stream",
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 502 });
    await db.from("documents").insert({
      org_id: contact.org_id,
      agent_id: contact.agent_id,
      contact_id: contact.id,
      deal_id: deal?.id ?? null,
      category,
      file_name: file.name,
      storage_path: path,
      size_bytes: file.size,
      uploaded_by: s.agent.id,
    });
  }
  await touchDeal(contact.id as string);
  return NextResponse.json({ ok: true, count: files.length });
}
