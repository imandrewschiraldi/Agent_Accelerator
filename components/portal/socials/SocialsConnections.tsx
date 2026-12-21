"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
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
    <div>
      {connectedSlug && !errorMessage && (
        <div
          className="pill"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            color: "#8ef0c8",
            borderColor: "rgba(52,211,153,0.4)",
            marginBottom: 18,
            width: "fit-content",
          }}
        >
          <Check width={14} height={14} />
          Connected successfully.
        </div>
      )}
      {errorMessage && (
        <div
          className="pill"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            color: "#f5a3a3",
            borderColor: "rgba(248,113,113,0.4)",
            marginBottom: 18,
            width: "fit-content",
          }}
        >
          <X width={14} height={14} />
          {errorMessage}
        </div>
      )}

      <div className="grid-2">
        {SOCIALS_PLATFORM_KEYS.map((key) => {
          const meta = SOCIALS_PLATFORM_META[key];
          const Icon = meta.icon;
          const account = accounts?.find((a) => a.platform === PLATFORM_ENUM[key]);

          return (
            <div key={key} className="card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  display: "flex",
                  height: 40,
                  width: 40,
                  flex: "none",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 10,
                  color: "#fff",
                  background: `linear-gradient(135deg, ${meta.brandColor}55, ${meta.brandColor}15)`,
                }}
              >
                <Icon width={18} height={18} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={{ fontWeight: 700, fontSize: 13.5 }}>{meta.label}</p>
                {accounts === null ? (
                  <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
                    <Loader2 width={12} height={12} className="animate-spin" /> Checking connection…
                  </p>
                ) : account ? (
                  <p style={{ fontSize: 12, color: "var(--sm-text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    Connected as <span style={{ color: "var(--sm-text)" }}>{account.displayName}</span>
                    {account.status === "NEEDS_REAUTH" && (
                      <span className="pill" style={{ marginLeft: 6, fontSize: 10, color: "var(--sm-orange)" }}>
                        Needs re-auth
                      </span>
                    )}
                  </p>
                ) : (
                  <p style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>Not connected</p>
                )}
              </div>
              {accounts !== null &&
                (account ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => disconnect(account.id)}
                    disabled={disconnecting === account.id}
                    style={{ flex: "none" }}
                  >
                    {disconnecting === account.id ? <Loader2 width={14} height={14} className="animate-spin" /> : "Disconnect"}
                  </button>
                ) : (
                  <a href={`/api/socials/oauth/${key}/start`} className="btn btn-primary btn-sm" style={{ flex: "none" }}>
                    Connect
                  </a>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
