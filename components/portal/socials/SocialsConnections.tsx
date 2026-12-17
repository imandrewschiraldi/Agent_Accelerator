"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type SocialAccountRow = {
  id: string;
  platform: string;
  externalId: string;
  displayName: string;
  avatarUrl: string | null;
  status: "ACTIVE" | "NEEDS_REAUTH" | "REVOKED";
  tokenExpiresAt: string | null;
  createdAt: string;
};

const PLATFORM_ENUM: Record<SocialsPlatformKey, string> = {
  instagram: "INSTAGRAM",
  facebook: "FACEBOOK",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};

export function SocialsConnections() {
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<SocialAccountRow[] | null>(null);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);

  const connectedSlug = searchParams.get("connected");
  const errorMessage = searchParams.get("error");

  function load() {
    fetch("/api/socials/connections")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accounts: SocialAccountRow[] } | null) => setAccounts(data?.accounts ?? []));
  }

  useEffect(() => {
    load();
  }, []);

  async function disconnect(accountId: string) {
    setDisconnecting(accountId);
    await fetch("/api/socials/connections", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accountId }),
    });
    setDisconnecting(null);
    load();
  }

  return (
    <div className="space-y-5">
      {connectedSlug && !errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--green)]/40 bg-[var(--green)]/10 px-4 py-2.5 text-sm text-[var(--green)]">
          <Check className="h-4 w-4 shrink-0" />
          Connected successfully.
        </div>
      )}
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-red-600/40 bg-red-600/10 px-4 py-2.5 text-sm text-red-400">
          <X className="h-4 w-4 shrink-0" />
          {errorMessage}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {SOCIALS_PLATFORM_KEYS.map((key) => {
          const meta = SOCIALS_PLATFORM_META[key];
          const Icon = meta.icon;
          const account = accounts?.find((a) => a.platform === PLATFORM_ENUM[key]);

          return (
            <Card key={key} className="flex items-center gap-4">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ background: `linear-gradient(135deg, ${meta.brandColor}55, ${meta.brandColor}15)` }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">{meta.label}</p>
                {accounts === null ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <Loader2 className="h-3 w-3 animate-spin" /> Checking connection…
                  </p>
                ) : account ? (
                  <p className="truncate text-xs text-muted">
                    Connected as <span className="text-white">{account.displayName}</span>
                    {account.status === "NEEDS_REAUTH" && (
                      <span className="ml-1.5 rounded bg-copper-gradient-12 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Needs re-auth
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="text-xs text-muted">Not connected</p>
                )}
              </div>
              {accounts !== null &&
                (account ? (
                  <Button
                    variant="ghost"
                    onClick={() => disconnect(account.id)}
                    disabled={disconnecting === account.id}
                    className="shrink-0"
                  >
                    {disconnecting === account.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Disconnect"}
                  </Button>
                ) : (
                  <a
                    href={`/api/socials/oauth/${key}/start`}
                    className={cn(
                      "font-condensed btn-metal-copper inline-flex shrink-0 items-center justify-center gap-2 rounded-md px-4 py-2 text-[13px] font-bold tracking-[0.08em] uppercase transition-colors",
                    )}
                  >
                    Connect
                  </a>
                ))}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
