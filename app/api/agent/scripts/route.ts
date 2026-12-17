import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Everything the native Guided Scripts page needs in one call: every
 * script type with its sections/blocks in order, and the full Objections
 * master sheet, keyed by category so a section's `objectionsKey` looks
 * straight into it. Content is admin-editable (see PATCH
 * /api/admin/scripts) — this always reads the live DB rows, never a
 * cached/static copy, so an admin's save shows up for every agent on their
 * next load with no deploy. */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const [scriptTypes, objectionCategories] = await Promise.all([
    db.scriptType.findMany({
      orderBy: { order: "asc" },
      include: {
        sections: {
          orderBy: { order: "asc" },
          include: { blocks: { orderBy: { order: "asc" } } },
        },
      },
    }),
    db.objectionCategory.findMany({ orderBy: { order: "asc" } }),
  ]);

  const objections = Object.fromEntries(
    objectionCategories.map((cat) => [
      cat.key,
      { id: cat.id, title: cat.title, sub: cat.sub, items: cat.items },
    ]),
  );

  return NextResponse.json({ scriptTypes, objections });
}
