import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

type BlockPatch = {
  id: string;
  html?: string;
  text?: string;
  heading?: string;
  label?: string;
  items?: unknown;
};
type SectionPatch = { id: string; title?: string };
type ObjectionPatch = {
  id: string;
  title?: string;
  sub?: string;
  items?: { q: string; a: string }[];
};

/** The one and only way script content changes after the initial seed —
 * everything the admin's "Save & Publish" step sends (block text, section
 * titles, objection category text/items) lands here as a single request and
 * applies in one transaction: either every edit the admin reviewed goes
 * live, or none does, so a failure partway through never leaves the page
 * half-updated for whoever's mid-call. The multi-step confirmation itself
 * (review the diff, then an explicit Save & Publish) lives client-side in
 * the admin edit UI — this endpoint is the single publish action behind it,
 * never called per-keystroke. */
export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = (await req.json()) as {
    blocks?: BlockPatch[];
    sections?: SectionPatch[];
    objectionCategories?: ObjectionPatch[];
  };
  const blocks = body.blocks ?? [];
  const sections = body.sections ?? [];
  const objectionCategories = body.objectionCategories ?? [];

  if (blocks.length === 0 && sections.length === 0 && objectionCategories.length === 0) {
    return NextResponse.json({ error: "Nothing to save" }, { status: 400 });
  }

  const updatedByName = guard.session.user.name ?? "Admin";

  await db.$transaction([
    ...blocks.map((b) =>
      db.scriptBlock.update({
        where: { id: b.id },
        data: {
          ...(b.html !== undefined ? { html: b.html } : {}),
          ...(b.text !== undefined ? { text: b.text } : {}),
          ...(b.heading !== undefined ? { heading: b.heading } : {}),
          ...(b.label !== undefined ? { label: b.label } : {}),
          ...(b.items !== undefined ? { items: b.items as Prisma.InputJsonValue } : {}),
        },
      }),
    ),
    ...sections.map((s) =>
      db.scriptSection.update({
        where: { id: s.id },
        data: { ...(s.title !== undefined ? { title: s.title } : {}) },
      }),
    ),
    ...objectionCategories.map((o) =>
      db.objectionCategory.update({
        where: { id: o.id },
        data: {
          ...(o.title !== undefined ? { title: o.title } : {}),
          ...(o.sub !== undefined ? { sub: o.sub } : {}),
          ...(o.items !== undefined ? { items: o.items as Prisma.InputJsonValue } : {}),
          updatedByName,
        },
      }),
    ),
  ]);

  return NextResponse.json({ ok: true, updatedByName, updatedAt: new Date().toISOString() });
}
