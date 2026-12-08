"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export function UploadForm() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-wrap items-center gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setStatus(null);
        const res = await fetch("/api/upload", { method: "POST", body: new FormData(e.currentTarget) });
        const json = await res.json().catch(() => ({}));
        setBusy(false);
        setStatus(res.ok ? "Imported. Check the banner at the top for counts." : json.error ?? "Upload failed");
      }}
    >
      <input name="file" type="file" accept=".xlsx,.csv" required className="text-sm" />
      <Button disabled={busy}>{busy ? "Importing…" : "Import file"}</Button>
      {status ? <span className="text-sm text-muted">{status}</span> : null}
    </form>
  );
}
