import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { parseUpload } from "@/lib/sheets/parse";
import { syncAgent } from "@/lib/sync";

export const maxDuration = 300;

/** Imports an .xlsx/.csv as a backup to the Google Sheet connection. */
export async function POST(request: Request) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "File is over 20 MB" }, { status: 400 });
  try {
    const grid = await parseUpload(file.name, await file.arrayBuffer());
    const runId = await syncAgent(s.agent.id, "upload", grid);
    return NextResponse.json({ ok: true, runId });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
