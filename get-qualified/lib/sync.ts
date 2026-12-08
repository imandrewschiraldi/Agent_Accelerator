import "server-only";
import { createHash } from "node:crypto";
import { adminDb } from "@/lib/supabase/admin";
import { readGoogleSheet } from "@/lib/sheets/google";
import { guessColumnMap, isTruthyConsent, parseRevenue, type ColumnMap } from "@/lib/sheets/mapping";
import { toE164 } from "@/lib/phone";
import { normalizeState } from "@/lib/time";
import { queueUntexted } from "@/lib/campaigns";
import type { Agent, Organization } from "@/lib/types";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export type SyncTrigger = "blast" | "poll" | "manual" | "upload" | "push" | "edit";

interface ParsedRow {
  hash: string;
  dataHash: string;
  businessName: string;
  ownerName: string;
  phones: string[];
  monthlyRevenue: number | null;
  timeInBusiness: string | null;
  state: string | null;
  notes: string | null;
  consent: boolean | null;
  extra: Record<string, string>;
}

/** Dedup key per the spec: business name + Phone 1 (first valid number). */
export function rowHash(businessName: string, firstPhone: string) {
  return sha(`${businessName.toLowerCase().replace(/\s+/g, " ").trim()}|${firstPhone}`);
}

/** The dedup key for a raw grid row, or null if it has no usable phone. */
export function rowHashForGridRow(headers: string[], raw: string[], map: ColumnMap): string | null {
  const cell = (h?: string) => {
    const i = h ? headers.indexOf(h) : -1;
    return i >= 0 ? String(raw[i] ?? "").trim() : undefined;
  };
  const phone = [cell(map.phone_1), cell(map.phone_2), cell(map.phone_3)].map(toE164).find(Boolean);
  return phone ? rowHash(cell(map.business_name) ?? "", phone) : null;
}

export function effectiveColumnMap(headers: string[], saved: Record<string, string> | null): ColumnMap {
  return { ...guessColumnMap(headers), ...((saved as ColumnMap) ?? {}) };
}

function parseRows(grid: string[][], map: ColumnMap): { rows: ParsedRow[]; skipped: number } {
  const headers = (grid[0] ?? []).map((h) => String(h ?? "").trim());
  const idx = (header?: string) => (header ? headers.indexOf(header) : -1);
  const mappedHeaders = new Set(Object.values(map));
  const rows: ParsedRow[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  for (const raw of grid.slice(1)) {
    const cell = (header?: string) => {
      const i = idx(header);
      return i >= 0 ? String(raw[i] ?? "").trim() : undefined;
    };
    if (!raw.some((c) => String(c ?? "").trim())) continue;

    const phones = [cell(map.phone_1), cell(map.phone_2), cell(map.phone_3)]
      .map(toE164)
      .filter((p): p is string => !!p)
      .filter((p, i, a) => a.indexOf(p) === i);
    if (phones.length === 0) {
      skipped++;
      continue;
    }

    const businessName = cell(map.business_name) ?? "";
    const ownerName =
      cell(map.owner_name) || [cell(map.first_name), cell(map.last_name)].filter(Boolean).join(" ").trim();
    const hash = rowHash(businessName, phones[0]);
    if (seen.has(hash)) continue;
    seen.add(hash);

    const extra: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h && !mappedHeaders.has(h) && String(raw[i] ?? "").trim()) extra[h] = String(raw[i]).trim();
    });

    rows.push({
      hash,
      dataHash: sha(JSON.stringify(raw)),
      businessName,
      ownerName,
      phones: phones.slice(0, 3),
      monthlyRevenue: parseRevenue(cell(map.monthly_revenue)),
      timeInBusiness: cell(map.time_in_business) || null,
      state: normalizeState(cell(map.state)),
      notes: cell(map.notes) || null,
      consent: map.consent ? isTruthyConsent(cell(map.consent)) : null,
      extra,
    });
  }
  return { rows, skipped };
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Reads an agent's sheet (or an uploaded grid) and upserts contacts and their
 * phones without duplicating existing rows. Only the "blast" trigger also
 * queues every consented, un-texted contact into the morning campaign.
 * Returns the sync_runs row id.
 */
export async function syncAgent(agentId: string, trigger: SyncTrigger, uploaded?: string[][]): Promise<string> {
  const db = adminDb();
  const { data: agent } = await db.from("agents").select("*").eq("id", agentId).single<Agent>();
  if (!agent) throw new Error("Agent not found");
  const { data: org } = await db.from("organizations").select("*").eq("id", agent.org_id).single<Organization>();
  if (!org) throw new Error("Organization not found");

  // Don't stack imports: reuse one that started in the last 10 minutes
  // (a blast still waits its turn so its queueing step isn't lost).
  if (trigger !== "blast") {
    const { data: running } = await db
      .from("sync_runs")
      .select("id")
      .eq("agent_id", agentId)
      .eq("status", "running")
      .gte("started_at", new Date(Date.now() - 10 * 60_000).toISOString())
      .limit(1)
      .maybeSingle();
    if (running) return running.id as string;
  }

  const { data: run, error: runErr } = await db
    .from("sync_runs")
    .insert({ org_id: org.id, agent_id: agentId, trigger })
    .select("id")
    .single();
  if (runErr || !run) throw new Error(runErr?.message ?? "Could not start sync");
  const runId = run.id as string;

  try {
    let grid: string[][];
    let modifiedAt: string | null = null;
    if (uploaded) {
      grid = uploaded;
    } else {
      if (!agent.google_sheet_id) throw new Error("No Google Sheet connected. Add one on Integrations.");
      const sheet = await readGoogleSheet(agent.org_id, agent.google_sheet_id, agent.google_sheet_tab);
      grid = sheet.rows;
      modifiedAt = sheet.modifiedAt;
    }

    const headers = (grid[0] ?? []).map((h) => String(h ?? "").trim());
    const map = effectiveColumnMap(headers, agent.sheet_column_map);
    if (!map.phone_1 || !headers.includes(map.phone_1)) {
      throw new Error("Couldn't find a Phone 1 column. Set the column mapping under Manage.");
    }

    const { rows, skipped } = parseRows(grid, map);

    // Find which rows already exist.
    const existing = new Map<string, { id: string; sheet_data_hash: string | null }>();
    for (const part of chunk(rows.map((r) => r.hash), 300)) {
      const { data } = await db
        .from("contacts")
        .select("id, sheet_row_hash, sheet_data_hash")
        .eq("agent_id", agentId)
        .in("sheet_row_hash", part);
      for (const c of data ?? []) existing.set(c.sheet_row_hash as string, { id: c.id as string, sheet_data_hash: c.sheet_data_hash as string | null });
    }

    const fresh = rows.filter((r) => !existing.has(r.hash));
    const changed = rows.filter((r) => {
      const e = existing.get(r.hash);
      return e && e.sheet_data_hash !== r.dataHash;
    });

    // Update changed rows' data (never their texting status).
    for (const r of changed) {
      await db
        .from("contacts")
        .update({
          business_name: r.businessName,
          owner_name: r.ownerName,
          monthly_revenue: r.monthlyRevenue,
          time_in_business: r.timeInBusiness,
          state: r.state,
          notes: r.notes,
          consent: r.consent,
          extra: r.extra,
          sheet_data_hash: r.dataHash,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.get(r.hash)!.id);
    }

    // Insert new contacts + phones.
    let consentedNew = 0;
    for (const part of chunk(fresh, 200)) {
      const { data: inserted, error } = await db
        .from("contacts")
        .insert(
          part.map((r) => {
            const consentOk = org.require_consent ? r.consent === true : r.consent !== false;
            return {
              org_id: org.id,
              agent_id: agentId,
              business_name: r.businessName,
              owner_name: r.ownerName,
              monthly_revenue: r.monthlyRevenue,
              time_in_business: r.timeInBusiness,
              state: r.state,
              notes: r.notes,
              consent: r.consent,
              extra: r.extra,
              source: uploaded ? "upload" : "google_sheet",
              sheet_row_hash: r.hash,
              sheet_data_hash: r.dataHash,
              texting_status: consentOk ? "untexted" : "skipped",
              skip_reason: consentOk
                ? null
                : map.consent
                  ? "No consent recorded in the sheet"
                  : "Sheet has no consent column (required by your agency's settings)",
            };
          }),
        )
        .select("id, sheet_row_hash, texting_status");
      if (error) throw new Error(error.message);

      const phoneRows = (inserted ?? []).flatMap((c) => {
        const r = part.find((p) => p.hash === c.sheet_row_hash)!;
        return r.phones.map((phone, i) => ({
          contact_id: c.id,
          agent_id: agentId,
          org_id: org.id,
          phone_e164: phone,
          priority: i + 1,
        }));
      });
      if (phoneRows.length) {
        const { error: phoneErr } = await db.from("contact_phones").insert(phoneRows);
        if (phoneErr) throw new Error(phoneErr.message);
      }
      for (const c of inserted ?? []) if (c.texting_status === "untexted") consentedNew++;
    }

    const { queued, note } = trigger === "blast" ? await queueUntexted(agent, org) : { queued: 0, note: null };

    await db
      .from("sync_runs")
      .update({
        status: "complete",
        finished_at: new Date().toISOString(),
        rows_seen: rows.length + skipped,
        rows_new: fresh.length,
        rows_updated: changed.length,
        rows_skipped: skipped + (fresh.length - consentedNew),
        texts_queued: queued,
        sheet_modified_at: modifiedAt,
        error: note,
      })
      .eq("id", runId);
  } catch (err) {
    await db
      .from("sync_runs")
      .update({ status: "failed", finished_at: new Date().toISOString(), error: (err as Error).message })
      .eq("id", runId);
  }
  return runId;
}
