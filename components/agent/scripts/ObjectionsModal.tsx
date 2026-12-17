"use client";

import { Modal } from "@/components/ui/Modal";
import type { ApiObjectionCategory } from "./types";

export function ObjectionsModal({
  category,
  onClose,
}: {
  category: ApiObjectionCategory | null;
  onClose: () => void;
}) {
  return (
    <Modal open={!!category} onClose={onClose} title={category?.title ?? "Objections"}>
      <div className="flex flex-col gap-3 p-6">
        {category && (
          <p className="-mt-2 mb-1 text-xs font-bold tracking-[0.1em] text-muted uppercase">
            {category.sub}
          </p>
        )}
        {category?.items.map((item, i) => (
          <div key={i} className="rounded-lg border border-border bg-background/40 p-4">
            <p className="mb-2 text-sm font-bold text-foreground">{item.q}</p>
            <p className="text-sm leading-relaxed text-muted">{item.a}</p>
          </div>
        ))}
      </div>
    </Modal>
  );
}
