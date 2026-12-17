"use client";

import { Modal } from "@/components/ui/Modal";
import type { ApiObjectionCategory } from "./types";
import styles from "./salesScript.module.css";
import { cn } from "@/lib/cn";

export function ObjectionsModal({
  category,
  onClose,
}: {
  category: ApiObjectionCategory | null;
  onClose: () => void;
}) {
  return (
    <Modal open={!!category} onClose={onClose} title={category?.title ?? "Objections"}>
      <div className={cn("flex flex-col gap-3 p-6", styles["theme-vars"])}>
        {category && <p className={styles["panel-head-text"]}>{category.sub}</p>}
        {category?.items.map((item, i) => (
          <div key={i} className={styles["panel-obj"]}>
            <p className={styles["obj-q"]}>{item.q}</p>
            <p className={styles["obj-a"]}>{item.a}</p>
          </div>
        ))}
      </div>
    </Modal>
  );
}
