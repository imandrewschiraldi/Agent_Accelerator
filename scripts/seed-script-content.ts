/** One-time loader for the native Guided Scripts feature's initial content,
 * ported from the old public/tools/sales-script.html tool into
 * lib/scripts/content/*. Safe to re-run: every row is looked up by its
 * stable `key` first and left completely untouched if it already exists,
 * so a later run never overwrites an admin's live edits — it only adds
 * script types/objection categories that aren't in the DB yet.
 *
 * Run with: npx tsx scripts/seed-script-content.ts
 * (Never run this against production without the user's explicit go-ahead
 * first — it's a write to the live DB like any other seed script.) */
import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { SCRIPT_TYPES } from "../lib/scripts/content";
import { OBJECTIONS } from "../lib/scripts/content/objections";
import type { Prisma } from "@prisma/client";

// Run directly with `tsx`, not through the Prisma CLI's own seed hook — so,
// same as prisma.config.ts, .env isn't loaded for us automatically.
loadEnvConfig(process.cwd());

const adapter = new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  for (const [key, cat] of Object.entries(OBJECTIONS)) {
    const existing = await prisma.objectionCategory.findUnique({ where: { key } });
    if (existing) {
      console.log(`Objection category "${key}" already exists, skipping.`);
      continue;
    }
    await prisma.objectionCategory.create({
      data: { key, title: cat.title, sub: cat.sub, items: cat.items as unknown as Prisma.InputJsonValue },
    });
    console.log(`Seeded objection category: ${key}`);
  }

  let typeOrder = 0;
  for (const type of SCRIPT_TYPES) {
    const existingType = await prisma.scriptType.findUnique({ where: { key: type.id } });
    if (existingType) {
      console.log(`Script type "${type.id}" already exists, skipping.`);
      typeOrder++;
      continue;
    }

    const created = await prisma.scriptType.create({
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
      const createdSection = await prisma.scriptSection.create({
        data: {
          scriptTypeId: created.id,
          title: section.title,
          order: sectionOrder++,
          objectionsKey: section.objectionsKey ?? null,
        },
      });

      let blockOrder = 0;
      for (const block of section.blocks) {
        // subDropdown stores its title/nested-blocks in the same generic
        // heading/items columns every other kind uses, just under
        // differently-named TS fields (title/blocks) for readability where
        // the content is authored.
        const isSubDropdown = block.kind === "subDropdown";
        await prisma.scriptBlock.create({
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
    console.log(`Seeded script type: ${type.label} (${type.sections.length} sections)`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
