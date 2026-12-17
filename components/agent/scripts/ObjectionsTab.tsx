"use client";

import { useMemo, useState } from "react";
import type { ApiObjectionCategory } from "./types";

/** The dedicated "Objections" master sheet (the 5th selector button) — every
 * objection category, grouped by which script type it belongs to (read off
 * the key's prefix: "iu_" -> IUL, "mp_" -> Mortgage Protection, etc.), so an
 * agent can reference any script's rebuttals without being mid-call on that
 * script. Each section's own "Objections" button (ObjectionsModal) shows
 * just its one category — this is the same underlying data, all of it, in
 * one place. */

const GROUP_LABELS: Record<string, string> = {
  mp: "Mortgage Protection",
  fe: "Veterans Final Expense",
  iu: "IUL / Cash Value",
  fia: "FIA / Annuity",
};

function groupKeyFor(key: string): string {
  const prefix = key.split("_")[0];
  return GROUP_LABELS[prefix] ? prefix : "other";
}

export function ObjectionsTab({
  objections,
}: {
  objections: Record<string, ApiObjectionCategory>;
}) {
  const groups = useMemo(() => {
    const byGroup = new Map<string, { key: string; category: ApiObjectionCategory }[]>();
    for (const [key, category] of Object.entries(objections)) {
      const g = groupKeyFor(key);
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g)!.push({ key, category });
    }
    return byGroup;
  }, [objections]);

  const groupOrder = ["mp", "fe", "iu", "fia", "other"].filter((g) => groups.has(g));
  const [active, setActive] = useState(groupOrder[0] ?? "other");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Objections Master Sheet</h2>
        <p className="text-sm text-muted">
          All rebuttals, word for word, from every script. Tap a category to switch.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {groupOrder.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setActive(g)}
            className={`font-condensed rounded-full px-4 py-2 text-[13px] font-bold tracking-[0.06em] uppercase transition-colors ${
              active === g
                ? "btn-metal-copper"
                : "border-[1.5px] border-border bg-transparent text-muted hover:border-copper-dim-gradient hover:text-foreground"
            }`}
          >
            {GROUP_LABELS[g] ?? "Other"}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        {(groups.get(active) ?? []).map(({ key, category }) => (
          <div key={key} className="flex flex-col gap-3">
            <p className="text-[11px] font-bold tracking-[0.12em] text-copper uppercase">
              {category.title} &mdash; {category.sub}
            </p>
            {category.items.map((item, i) => (
              <div key={i} className="rounded-lg border border-border bg-background/40 p-4">
                <p className="mb-2 text-sm font-bold text-foreground">{item.q}</p>
                <p className="text-sm leading-relaxed text-muted">{item.a}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
