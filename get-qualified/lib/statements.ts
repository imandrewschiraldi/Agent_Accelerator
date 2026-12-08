import "server-only";
import { fullPlatform } from "@/lib/plan";
import { randomUUID } from "node:crypto";
import { adminDb } from "@/lib/supabase/admin";
import { readDocument, type StatementExtract } from "@/lib/ai";
import { alert, onStatementsReceived } from "@/lib/automation";
import { DOC_LABELS, type DocCategory } from "@/lib/stages";
import { money } from "@/lib/format";
import type { Agent } from "@/lib/types";

// Reads uploaded or texted documents with Claude, files them under the right
// category, and fills the deal's underwriting numbers from bank statements.
// The agent always checks the numbers: alerts and the Underwriting tab say so.

const READABLE = ["application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX_BYTES = 20 * 1024 * 1024; // keeps a base64 PDF under the API's request limit

type DocAgent = Pick<Agent, "id" | "org_id" | "ai_read_statements" | "ai_fill_fields" | "ai_move_stages" | "ai_create_tasks">;

const AGENT_COLS = "id, org_id, ai_read_statements, ai_fill_fields, ai_move_stages, ai_create_tasks";

function mediaTypeFor(name: string, given: string | null) {
  if (given && READABLE.includes(given)) return given;
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" } as Record<string, string>)[ext] ?? given ?? "";
}

/** Reads one document. Safe to call more than once. */
export async function analyzeDocument(documentId: string) {
  const db = adminDb();
  const { data: doc } = await db
    .from("documents")
    .select("id, org_id, agent_id, contact_id, deal_id, category, file_name, storage_path, size_bytes")
    .eq("id", documentId)
    .single();
  if (!doc) return;
  const { data: agent } = await db.from("agents").select(AGENT_COLS).eq("id", doc.agent_id).single<DocAgent>();
  if (!agent?.ai_read_statements) return;
  // Reading statements is part of the full platform (underwriting lives in the Home CRM).
  if (!(await fullPlatform(doc.org_id as string))) return;
  // Signed apps, IDs and contracts uploaded under their own category don't need reading.
  if (!["bank_statements", "other"].includes(doc.category as string)) return;

  const mark = (ai_status: string, ai_extract: unknown = null) => db.from("documents").update({ ai_status, ai_extract }).eq("id", doc.id);
  const { data: blob, error } = await db.storage.from("documents").download(doc.storage_path as string);
  if (error || !blob) return void (await mark("error", { error: "Couldn't open the file." }));
  const mediaType = mediaTypeFor(doc.file_name as string, blob.type || null);
  if (!READABLE.includes(mediaType)) return void (await mark("skipped", { error: "Only PDFs and photos can be read." }));
  if (blob.size > MAX_BYTES) return void (await mark("skipped", { error: "Over 20 MB; too large to read automatically." }));

  const { data: contact } = await db.from("contacts").select("business_name").eq("id", doc.contact_id).single();
  const businessName = (contact?.business_name as string) ?? "";
  await mark("pending");
  let extract: StatementExtract;
  try {
    extract = await readDocument(
      { data: Buffer.from(await blob.arrayBuffer()), mediaType, businessName },
      { agentId: agent.id, orgId: agent.org_id },
    );
  } catch (err) {
    await mark("error", { error: (err as Error).message.slice(0, 300) });
    return;
  }

  const category = extract.doc_type as DocCategory;
  await db.from("documents").update({ ai_status: "done", ai_extract: extract, category }).eq("id", doc.id);
  if (category === "bank_statements") {
    await fillFromStatements(doc.contact_id as string, agent);
    await onStatementsReceived(doc.contact_id as string, agent, businessName);
  }
}

/** Combines every read bank statement on the contact into the deal's numbers (empty fields only). */
export async function fillFromStatements(contactId: string, agent: DocAgent) {
  const db = adminDb();
  const { data: docs } = await db
    .from("documents")
    .select("ai_extract")
    .eq("contact_id", contactId)
    .eq("category", "bank_statements")
    .eq("ai_status", "done");
  const extracts = (docs ?? []).map((d) => d.ai_extract as StatementExtract).filter(Boolean);
  const byMonth = new Map<string, StatementExtract["months"][number]>();
  for (const e of extracts) for (const m of e.months ?? []) if (m.month) byMonth.set(m.month, m);
  const months = [...byMonth.values()];
  if (!months.length) return;

  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const deposits = avg(months.map((m) => m.total_deposits));
  const adb = avg(months.map((m) => m.average_daily_balance));
  const nsf = months.reduce((s, m) => s + (m.nsf_count || 0), 0);
  const funders = new Set(extracts.flatMap((e) => (e.positions ?? []).map((p) => p.funder.trim().toUpperCase())).filter(Boolean));
  const flags = [...new Set(extracts.flatMap((e) => e.flags ?? []))];

  const { data: deal } = await db
    .from("deals")
    .select("id, monthly_gross_revenue, avg_daily_balance, nsf_count, existing_positions, ai_filled")
    .eq("contact_id", contactId)
    .not("stage", "in", "(funded,dead)")
    .maybeSingle();
  if (deal && agent.ai_fill_fields) {
    // Statement numbers replace what the AI guessed from texts, but never what a person typed.
    const aiOwned = new Set<string>((deal.ai_filled as string[]) ?? []);
    const patch: Record<string, unknown> = {};
    const set = (col: string, v: number | null) => {
      if (v == null) return;
      const cur = (deal as Record<string, unknown>)[col];
      if (cur == null || aiOwned.has(col)) patch[col] = v;
    };
    set("monthly_gross_revenue", deposits);
    set("avg_daily_balance", adb);
    set("nsf_count", nsf);
    set("existing_positions", funders.size);
    if (Object.keys(patch).length) {
      await db.from("deals").update({ ...patch, ai_filled: [...new Set([...aiOwned, ...Object.keys(patch)])] }).eq("id", deal.id);
    }
  }

  const { data: contact } = await db.from("contacts").select("business_name").eq("id", contactId).single();
  const bits = [
    `${months.length} month${months.length === 1 ? "" : "s"} read`,
    deposits != null ? `avg deposits ${money(deposits)}` : null,
    adb != null ? `ADB ${money(adb)}` : null,
    `${nsf} NSF${nsf === 1 ? "" : "s"}`,
    `${funders.size} position${funders.size === 1 ? "" : "s"}`,
  ].filter(Boolean);
  await alert(
    agent.org_id,
    agent.id,
    contactId,
    "statements_read",
    `${contact?.business_name || "Statements"}: ${bits.join(", ")}.${flags.length ? ` Check: ${flags.slice(0, 2).join("; ")}.` : ""} Verify before submitting.`,
  );
}

/** Saves files a lead texted (Sendblue media URLs) into the vault and queues them for reading. */
export async function saveTextedFiles(
  urls: string[],
  ctx: { orgId: string; agentId: string; contactId: string },
): Promise<string[]> {
  const db = adminDb();
  const { data: deal } = await db
    .from("deals")
    .select("id")
    .eq("contact_id", ctx.contactId)
    .not("stage", "in", "(funded,dead)")
    .maybeSingle();
  const saved: string[] = [];
  for (const raw of urls.slice(0, 10)) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    const res = await fetch(url, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) continue;
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > 25 * 1024 * 1024) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) continue;
    const base = decodeURIComponent(url.pathname.split("/").pop() || "file").replace(/[^\w.\- ]+/g, "_").slice(-100);
    const type = mediaTypeFor(base, res.headers.get("content-type")?.split(";")[0] ?? null);
    const path = `${ctx.orgId}/${ctx.contactId}/${randomUUID()}-${base}`;
    const { error } = await db.storage.from("documents").upload(path, buf, { contentType: type || "application/octet-stream" });
    if (error) continue;
    const { data: doc } = await db
      .from("documents")
      .insert({
        org_id: ctx.orgId, agent_id: ctx.agentId, contact_id: ctx.contactId, deal_id: deal?.id ?? null,
        category: "other", file_name: base, storage_path: path, size_bytes: buf.length, source: "text",
      })
      .select("id")
      .single();
    if (doc) saved.push(doc.id as string);
  }
  return saved;
}

/** One line for the document list: what the AI read. */
export function extractLine(extract: StatementExtract | { error?: string } | null): string | null {
  if (!extract) return null;
  if ("error" in extract && extract.error) return extract.error;
  const e = extract as StatementExtract;
  if (e.doc_type !== "bank_statements") return `Looks like: ${DOC_LABELS[e.doc_type as DocCategory] ?? e.doc_type}`;
  return (e.months ?? [])
    .map((m) => `${m.month}: deposits ${m.total_deposits != null ? money(m.total_deposits) : "?"}, ADB ${m.average_daily_balance != null ? money(m.average_daily_balance) : "?"}, ${m.nsf_count} NSF`)
    .join(" · ");
}
