import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { SCRIPT_TYPES } from "@/lib/scripts/content";
import { OBJECTIONS } from "@/lib/scripts/content/objections";

/** One-time production loader for the native Guided Scripts feature's
 * initial content — the HTTP-reachable twin of scripts/seed-script-content.ts,
 * since that script needs a direct DATABASE_URL this session never has for
 * the live database. Every row is looked up by its stable `key` first and
 * left untouched if it already exists, so re-running this is always safe
 * and never overwrites an admin's live edits. Remove this route once
 * production has been seeded — it isn't meant to stay. */
export async function POST() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const seededObjections: string[] = [];
  const skippedObjections: string[] = [];
  for (const [key, cat] of Object.entries(OBJECTIONS)) {
    const existing = await db.objectionCategory.findUnique({ where: { key } });
    if (existing) {
      skippedObjections.push(key);
      continue;
    }
    await db.objectionCategory.create({
      data: { key, title: cat.title, sub: cat.sub, items: cat.items as unknown as Prisma.InputJsonValue },
    });
    seededObjections.push(key);
  }

  const seededTypes: string[] = [];
  const skippedTypes: string[] = [];
  let typeOrder = 0;
  for (const type of SCRIPT_TYPES) {
    const existingType = await db.scriptType.findUnique({ where: { key: type.id } });
    if (existingType) {
      skippedTypes.push(type.id);
      typeOrder++;
      continue;
    }

    const created = await db.scriptType.create({
      data: {
        key: type.id,
        label: type.label,
        heading: type.heading,
        mindset: type.mindset,
        order: typeOrder++,
      },
    });

    let sectionOrder = 0;
    for (const section of type.sections) {
      const createdSection = await db.scriptSection.create({
        data: {
          scriptTypeId: created.id,
          title: section.title,
          order: sectionOrder++,
          objectionsKey: section.objectionsKey ?? null,
        },
      });

      let blockOrder = 0;
      for (const block of section.blocks) {
        const isSubDropdown = block.kind === "subDropdown";
        await db.scriptBlock.create({
          data: {
            sectionId: createdSection.id,
            order: blockOrder++,
            kind: block.kind,
            html: "html" in block ? block.html : null,
            text: "text" in block ? block.text : null,
            heading: isSubDropdown ? block.title : "heading" in block ? block.heading : null,
            label: "label" in block ? block.label : null,
            items: isSubDropdown
              ? (block.blocks as unknown as Prisma.InputJsonValue)
              : "items" in block
                ? (block.items as unknown as Prisma.InputJsonValue)
                : undefined,
          },
        });
      }
    }
    seededTypes.push(type.id);
  }

  return NextResponse.json({ seededObjections, skippedObjections, seededTypes, skippedTypes });
}
