"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";

type WritingNumber = { id: string; writingNumber: string; wholesaler: string | null; carrier: { name: string } };

type ComplianceUser = {
  id: string;
  name: string;
  email: string;
  licenseExpiresAt: string | null;
  eoExpiresAt: string | null;
  amlExpiresAt: string | null;
  carrierWritingNumbers: WritingNumber[];
};

function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

/** Red if already expired, amber if expiring within 30 days, otherwise no
 *  highlight — the same quick-scan signal the 30-day warning cron and the
 *  admin alert on actual expiration are built around. */
function expirationClass(iso: string | null): string {
  if (!iso) return "";
  const days = (new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (days < 0) return "border-red-light! text-red-light";
  if (days <= 30) return "border-gold! text-gold";
  return "";
}

/** Admin's view/edit of every agent's compliance record — License/E&O/AML
 *  expiration dates (editable here) and carrier writing numbers (view
 *  only; agents manage those from their own Profile). Alerts on expiring
 *  or expired records are handled separately by the compliance-check cron. */
export function CompliancePanel() {
  const [users, setUsers] = useState<ComplianceUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { license?: string; eo?: string; aml?: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  function load() {
    fetch("/api/admin/compliance")
      .then((res) => res.json())
      .then((data) => {
        setUsers(data.users ?? []);
        setLoading(false);
      });
  }

  useEffect(() => {
    load();
  }, []);

  async function saveField(userId: string, field: "licenseExpiresAt" | "eoExpiresAt" | "amlExpiresAt", value: string) {
    setSavingId(userId);
    const res = await fetch(`/api/admin/compliance/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value || null }),
    });
    setSavingId(null);
    if (res.ok) {
      const data = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u)));
    }
  }

  if (loading) {
    return <Skeleton rows={4} />;
  }

  return (
    <Card>
      <p className="mb-4 text-sm text-muted">
        License/E&amp;O/AML expiration dates for every active agent — edit any date directly. Writing numbers are
        managed by each agent on their own Profile page.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              <th className="py-2 pr-4">Agent</th>
              <th className="py-2 pr-4">License Expires</th>
              <th className="py-2 pr-4">E&amp;O Expires</th>
              <th className="py-2 pr-4">AML Expires</th>
              <th className="py-2 pr-4">Writing Numbers</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              const draft = drafts[user.id] ?? {};
              return (
                <tr key={user.id} className="border-b border-border/60 align-top">
                  <td className="py-2 pr-4">
                    <p className="text-white">{user.name}</p>
                    <p className="text-xs text-muted">{user.email}</p>
                  </td>
                  {(
                    [
                      { key: "license" as const, field: "licenseExpiresAt" as const, value: user.licenseExpiresAt },
                      { key: "eo" as const, field: "eoExpiresAt" as const, value: user.eoExpiresAt },
                      { key: "aml" as const, field: "amlExpiresAt" as const, value: user.amlExpiresAt },
                    ]
                  ).map(({ key, field, value }) => (
                    <td key={key} className="py-2 pr-4">
                      <input
                        type="date"
                        value={draft[key] ?? toDateInputValue(value)}
                        disabled={savingId === user.id}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [user.id]: { ...prev[user.id], [key]: e.target.value } }))}
                        onBlur={(e) => saveField(user.id, field, e.target.value)}
                        className={cn(
                          "h-9 w-40 rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none",
                          expirationClass(value),
                        )}
                      />
                    </td>
                  ))}
                  <td className="py-2 pr-4">
                    {user.carrierWritingNumbers.length === 0 ? (
                      <span className="text-xs text-muted">None on file</span>
                    ) : (
                      <ul className="space-y-0.5 text-xs text-muted">
                        {user.carrierWritingNumbers.map((w) => (
                          <li key={w.id}>
                            {w.carrier.name} — {w.writingNumber}
                            {w.wholesaler && ` (${w.wholesaler})`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
