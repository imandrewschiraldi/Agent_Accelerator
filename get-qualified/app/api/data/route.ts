import { NextResponse } from "next/server";
import { agentOrNull } from "@/lib/session";
import { readGoogleSheet } from "@/lib/sheets/google";
import { effectiveColumnMap, rowHashForGridRow } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** Live read of the agent's Google Sheet for the Lead Data grid, with each row's platform status. */
export async function GET() {
  const s = await agentOrNull();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!s.agent.google_sheet_id) return NextResponse.json({ error: "no-sheet" }, { status: 404 });

  try {
    const sheet = await readGoogleSheet(s.agent.org_id, s.agent.google_sheet_id, s.agent.google_sheet_tab);
    const width = Math.max(0, ...sheet.rows.map((r) => r.length));
    const headers = Array.from({ length: width }, (_, i) => String(sheet.rows[0]?.[i] ?? "").trim());
    const body = sheet.rows.slice(1).map((r) => Array.from({ length: width }, (_, i) => String(r[i] ?? "")));
    const map = effectiveColumnMap(headers, s.agent.sheet_column_map);
    const hashes = body.map((r) => rowHashForGridRow(headers, r, map));

    const statusByHash = new Map<string, { id: string; texting_status: string; sentiment_tag: string }>();
    const unique = [...new Set(hashes.filter((h): h is string => !!h))];
    for (let i = 0; i < unique.length; i += 300) {
      const { data } = await s.supabase
        .from("contacts")
        .select("id, sheet_row_hash, texting_status, sentiment_tag")
        .eq("agent_id", s.agent.id)
        .in("sheet_row_hash", unique.slice(i, i + 300));
      for (const c of data ?? []) statusByHash.set(c.sheet_row_hash as string, c as { id: string; texting_status: string; sentiment_tag: string });
    }

    return NextResponse.json({
      title: sheet.title,
      tab: sheet.tab,
      modifiedAt: sheet.modifiedAt,
      fetchedAt: new Date().toISOString(),
      canEdit: s.agent.sheet_can_edit,
      headers,
      // Column positions the filters read (-1 = not in the sheet).
      fields: {
        revenue: map.monthly_revenue ? headers.indexOf(map.monthly_revenue) : -1,
        timeInBusiness: map.time_in_business ? headers.indexOf(map.time_in_business) : -1,
        phones: [map.phone_1, map.phone_2, map.phone_3].map((h) => (h ? headers.indexOf(h) : -1)).filter((i) => i >= 0),
      },
      rows: body.map((cells, i) => {
        const c = hashes[i] ? statusByHash.get(hashes[i]!) : undefined;
        return { cells, contactId: c?.id ?? null, status: c?.texting_status ?? null, sentiment: c?.sentiment_tag ?? null };
      }),
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
