import { NextResponse, after } from "next/server";
import { agentOrNull } from "@/lib/session";
import { writeGoogleCell } from "@/lib/sheets/google";
import { effectiveColumnMap, rowHashForGridRow, syncAgent } from "@/lib/sync";

export const maxDuration = 120;

/** Inline edit from the Lead Data grid: write to Google, then re-import so Postgres matches. */
export async function POST(request: Request) {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { agent } = s;
  if (!agent.google_sheet_id || !agent.google_sheet_tab) return NextResponse.json({ error: "No sheet connected" }, { status: 400 });
  if (!agent.sheet_can_edit) {
    return NextResponse.json({ error: "Share the sheet with the platform as an Editor to edit here." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    row?: number;
    col?: number;
    value?: string;
    headers?: string[];
    rowCells?: string[];
  } | null;
  if (!body || !Number.isInteger(body.row) || !Number.isInteger(body.col) || body.row! < 0 || body.col! < 0) {
    return NextResponse.json({ error: "Bad cell" }, { status: 400 });
  }
  try {
    // row 0 in the grid body is sheet row 2 (row 1 is headers).
    await writeGoogleCell(agent.org_id, agent.google_sheet_id, agent.google_sheet_tab, body.row! + 1, body.col!, String(body.value ?? ""));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
  // Editing the business name or a phone changes the row's dedup key; move the
  // existing contact to the new key so the re-import doesn't duplicate it.
  if (Array.isArray(body.headers) && Array.isArray(body.rowCells)) {
    const map = effectiveColumnMap(body.headers, agent.sheet_column_map);
    const before = rowHashForGridRow(body.headers, body.rowCells, map);
    const nextCells = [...body.rowCells];
    nextCells[body.col!] = String(body.value ?? "");
    const after_ = rowHashForGridRow(body.headers, nextCells, map);
    if (before && after_ && before !== after_) {
      await s.supabase.from("contacts").update({ sheet_row_hash: after_ }).eq("agent_id", agent.id).eq("sheet_row_hash", before);
    }
  }
  after(() => syncAgent(agent.id, "edit").then(() => undefined));
  return NextResponse.json({ ok: true });
}
