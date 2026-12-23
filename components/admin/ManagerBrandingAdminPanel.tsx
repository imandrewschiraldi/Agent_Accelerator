"use client";

import { useEffect, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";

type ManagerRow = {
  id: string;
  name: string;
  email: string;
  logoUrl: string | null;
  accentColor: string | null;
};

const DEFAULT_COLOR = "#c66d35";

export function ManagerBrandingAdminPanel() {
  const [managers, setManagers] = useState<ManagerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch("/api/admin/manager-branding")
      .then((res) => res.json())
      .then((data) => setManagers(data.managers ?? []))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load."));
  }

  useEffect(() => {
    load();
  }, []);

  if (error) return <p className="text-sm text-red-light">{error}</p>;
  if (!managers) return <Skeleton rows={4} />;

  if (managers.length === 0) {
    return (
      <p className="text-sm text-muted">
        No manager accounts yet — promote an agent to Manager on the Agents page to start assigning custom branding.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Give a manager their own logo and accent color. It applies across that manager&apos;s own view and their whole
        downline (every agent reporting up to them, directly or through a sub-manager) — purely visual, so their
        production still counts toward the same Agency Dashboard and Leaderboard everyone else shares. Leave both
        blank for the stock Tier 1 Financial look.
      </p>
      {managers.map((m) => (
        <ManagerBrandingRow key={m.id} manager={m} onSaved={load} />
      ))}
    </div>
  );
}

function ManagerBrandingRow({
  manager,
  onSaved,
}: {
  manager: ManagerRow;
  onSaved: () => void;
}) {
  const [accentColor, setAccentColor] = useState(manager.accentColor ?? "");
  const [logoUrl, setLogoUrl] = useState(manager.logoUrl);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patch(body: { logoUrl?: string | null; accentColor?: string | null }) {
    const res = await fetch(`/api/admin/manager-branding/${manager.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to save.");
    return data;
  }

  async function onFilePicked(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const blob = await upload(file.name, file, {
        access: "public",
        handleUploadUrl: "/api/admin/announcements/upload",
        clientPayload: JSON.stringify({ kind: "image" }),
      });
      await patch({ logoUrl: blob.url });
      setLogoUrl(blob.url);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function saveColor() {
    setError(null);
    setSaving(true);
    try {
      await patch({ accentColor: accentColor.trim() || null });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function clearAll() {
    if (!confirm(`Remove ${manager.name}'s custom branding?`)) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/manager-branding/${manager.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to clear.");
      }
      setAccentColor("");
      setLogoUrl(null);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear.");
    } finally {
      setSaving(false);
    }
  }

  const hasBranding = Boolean(logoUrl || accentColor);

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-condensed text-base font-bold text-foreground">{manager.name}</p>
          <p className="text-xs text-muted">{manager.email}</p>
        </div>
        {hasBranding && (
          <Button variant="ghost" onClick={clearAll} disabled={saving}>
            Clear Branding
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-3">
          {logoUrl ? (
            // Arbitrary admin-uploaded image — a plain <img>, same reasoning
            // as Sidebar's branded-logo spot, preserves its real aspect
            // ratio instead of next/image's required width/height.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-10 w-auto max-w-[140px] object-contain" />
          ) : (
            <span className="text-xs text-muted">No custom logo</span>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={(e) => onFilePicked(e.target.files?.[0] ?? null)}
            disabled={uploading}
            className="min-w-0 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface2 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-foreground"
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : DEFAULT_COLOR}
            onChange={(e) => setAccentColor(e.target.value)}
            className="h-9 w-9 cursor-pointer rounded border border-border bg-transparent p-0"
          />
          <Input
            placeholder="#c66d35"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            className="w-28"
          />
          <Button onClick={saveColor} disabled={saving}>
            {saving ? "Saving..." : "Save Color"}
          </Button>
        </div>
      </div>

      {uploading && <p className="text-xs text-muted">Uploading logo...</p>}
      {error && <p className="text-sm text-red-light">{error}</p>}
    </Card>
  );
}
