"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DOC_CATEGORIES, DOC_LABELS, type DocCategory } from "@/lib/stages";
import { Button, Select } from "@/components/ui";

export function DocUpload({ contactId }: { contactId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<DocCategory>("bank_statements");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const fd = new FormData();
    fd.set("contact_id", contactId);
    fd.set("category", category);
    for (const f of Array.from(files)) fd.append("files", f);
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/documents", { method: "POST", body: fd });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? `Uploaded ${json.count} file${json.count === 1 ? "" : "s"}.` : json.error ?? "Upload failed.");
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        upload(e.dataTransfer.files);
      }}
      className={`rounded-lg border-2 border-dashed p-4 text-sm ${drag ? "border-mint bg-mint-50" : "border-line"}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Select value={category} onChange={(e) => setCategory(e.target.value as DocCategory)} className="max-w-[200px]">
          {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{DOC_LABELS[c]}</option>)}
        </Select>
        <input ref={input} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} accept=".pdf,.png,.jpg,.jpeg,.heic,.doc,.docx,.xlsx,.csv" />
        <Button type="button" variant="accent" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : "Choose files"}
        </Button>
        <span className="text-muted">or drop them here (25 MB max each)</span>
      </div>
      {msg ? <p className="mt-2 text-xs text-muted">{msg}</p> : null}
    </div>
  );
}
