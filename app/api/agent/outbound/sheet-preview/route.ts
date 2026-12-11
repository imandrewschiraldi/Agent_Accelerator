import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { readSheet } from "@/lib/outbound/googleSheets";
import { guessColumnMap } from "@/lib/outbound/contactIngest";

/** Reads just the header row + a few sample rows of the agent's sheet so
 *  Manage's column-map step can show real column names and a starting
 *  guess, without running a full sync. */
export async function POST(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const sheetId = body?.sheetId as string | undefined;
  const sheetTab = body?.sheetTab as string | undefined;
  if (!sheetId || !sheetTab) {
    return NextResponse.json({ error: "sheetId and sheetTab are required" }, { status: 400 });
  }

  try {
    const { headers, rows } = await readSheet(sheetId, sheetTab);
    return NextResponse.json({
      headers,
      sampleRows: rows.slice(0, 5).map((r) => r.values),
      guessedColumnMap: guessColumnMap(headers),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not read that sheet.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
