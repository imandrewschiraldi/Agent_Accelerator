"use client";

import { useMemo, useState } from "react";
import type { ApiObjectionCategory } from "./types";
import styles from "./salesScript.module.css";
import { cn } from "@/lib/cn";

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
    <div>
      <div className={styles["dial-card"]}>
        <h2>Objections Master Sheet</h2>
        <p>All rebuttals, word for word, from every script. Tap a category to switch.</p>
      </div>

      <div className={styles["obj-screen-tabs"]}>
        {groupOrder.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setActive(g)}
            className={cn(styles["obj-tab"], active === g && styles.active)}
          >
            {GROUP_LABELS[g] ?? "Other"}
          </button>
        ))}
      </div>

      {(groups.get(active) ?? []).map(({ key, category }) => (
        <div key={key}>
          <p className={styles["obj-section-label"]}>
            {category.title} &mdash; {category.sub}
          </p>
          {category.items.map((item, i) => (
            <div key={i} className={styles["obj-item"]}>
              <p className={styles.oq}>{item.q}</p>
              <p className={styles.oa}>{item.a}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
