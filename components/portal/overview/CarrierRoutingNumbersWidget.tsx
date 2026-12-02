"use client";

import { useEffect, useState } from "react";
import { Landmark, Copy, Check } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { getCarrierLogoFile } from "@/lib/carrierLogos";
import { chatInitials } from "@/lib/chat";

type RoutingEntry = { id: string; routingNumber: string; carrier: { id: string; name: string } };

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy(e: React.MouseEvent) {
    e.stopPropagation();
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label="Copy routing number"
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface2 hover:text-foreground"
    >
      {copied ? <Check className="h-3 w-3 text-teal-light" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

/** One carrier's logo (or an initials badge when this carrier has no logo
 *  file) — the routing number itself only shows in a tooltip on hover, per
 *  request: the Overview tile is meant as a glanceable row of carrier
 *  marks, not a readout of sensitive-looking numbers sitting in plain
 *  sight on the dashboard everyone sees first. */
function CarrierLogoTile({ entry }: { entry: RoutingEntry }) {
  const logoFile = getCarrierLogoFile(entry.carrier.name);

  return (
    <div className="group relative">
      <div className="flex h-14 w-20 items-center justify-center rounded-md border border-border/60 bg-surface2 px-2 py-2 transition-colors group-hover:border-copper-focus-gradient">
        {logoFile ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/carrier-logos/${logoFile}`}
            alt={entry.carrier.name}
            className="carrier-logo-img h-full w-full object-contain"
          />
        ) : (
          <span className="font-condensed text-sm font-extrabold text-muted">
            {chatInitials(entry.carrier.name)}
          </span>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-md border border-border bg-surface px-3 py-2 opacity-0 shadow-lg transition-opacity group-hover:pointer-events-auto group-hover:opacity-100">
        <p className="text-xs font-semibold text-white">{entry.carrier.name}</p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="font-mono text-xs text-muted">{entry.routingNumber}</span>
          <CopyButton value={entry.routingNumber} />
        </div>
      </div>
    </div>
  );
}

/** Self-fetching, like MiniLeaderboard — the signed-in agent's own carrier
 *  routing numbers (set on their Profile page, not admin-configured, since
 *  agents are paid directly by each carrier into their own bank account).
 *  Registered as a full-width Overview tile right under the calendar (see
 *  lib/overviewWidgets.ts); hides itself entirely until the agent has
 *  entered at least one. */
export function CarrierRoutingNumbersWidget() {
  const [entries, setEntries] = useState<RoutingEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/profile/carrier-routing-numbers")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => !cancelled && setEntries(data.entries ?? []))
      .catch(() => !cancelled && setEntries((e) => e ?? []));
    return () => {
      cancelled = true;
    };
  }, []);

  if (entries !== null && entries.length === 0) return null;

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 border-b border-border pb-4">
        <Landmark className="h-[18px] w-[18px]" style={{ color: "var(--copper-metal-hi)" }} />
        <h3 className="font-condensed text-[15.5px] font-extrabold tracking-wide text-white uppercase">
          Carrier Routing Numbers
        </h3>
        <span className="text-xs text-muted">— hover a carrier</span>
      </div>

      {!entries ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {entries.map((entry) => (
            <CarrierLogoTile key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </Card>
  );
}
