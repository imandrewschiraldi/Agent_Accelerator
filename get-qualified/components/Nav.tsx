"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

type Item = { href: string; label: string; icon: string };

const HOME: Item[] = [
  { href: "/dashboard", label: "Dashboard", icon: "▤" },
  { href: "/pipeline", label: "Pipeline", icon: "▥" },
  { href: "/contacts", label: "Contacts", icon: "◉" },
  { href: "/tasks", label: "My Tasks", icon: "✓" },
  { href: "/calendar", label: "Calendar", icon: "▦" },
  { href: "/advances", label: "Funded Advances", icon: "$" },
];

const OUTBOUND: Item[] = [
  { href: "/outbound", label: "Overview", icon: "▁▃▅" },
  { href: "/inbox", label: "Inbox", icon: "✉" },
  { href: "/data", label: "Outbound Leads", icon: "▦" },
  { href: "/campaigns", label: "Campaigns", icon: "➤" },
  { href: "/ai-agent", label: "AI Agent", icon: "✦" },
  { href: "/settings", label: "Manage", icon: "⚙" },
];

const OUTBOUND_PREFIXES = OUTBOUND.map((i) => i.href);

export function isOutboundPath(path: string) {
  return OUTBOUND_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function Nav({
  crmLocked,
  isAdmin,
  unread,
  textsToday,
  dailyCap,
}: {
  crmLocked: boolean;
  isAdmin: boolean;
  unread: number;
  textsToday: number;
  dailyCap: number;
}) {
  const path = usePathname();
  const outbound = isOutboundPath(path);
  const items = outbound ? OUTBOUND : HOME;
  // Shown in both suites.
  const shared: Item[] = [{ href: "/integrations", label: "Integrations", icon: "⚡" }, ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: "★" }] : [])];

  return (
    <div className="flex flex-1 flex-col">
      {/* Suite switch */}
      <div className="mb-5 grid grid-cols-2 rounded-lg bg-black/20 p-1 text-sm">
        <Link
          href="/dashboard"
          className={clsx("rounded-md py-1.5 text-center transition", !outbound ? "bg-white font-medium text-brand" : "text-white/70 hover:text-white")}
        >
          {crmLocked ? "🔒 " : ""}Home
        </Link>
        <Link
          href="/outbound"
          className={clsx("rounded-md py-1.5 text-center transition", outbound ? "bg-mint font-medium text-brand-900" : "text-white/70 hover:text-white")}
        >
          Outbound Suite
        </Link>
      </div>

      <nav className="space-y-0.5">
        {[...items, ...shared].map((it, i) => {
          const active = path === it.href || path.startsWith(`${it.href}/`);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={clsx(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition",
                i === items.length && "mt-3 border-t border-white/10 pt-3",
                active ? (outbound ? "bg-mint font-medium text-brand-900" : "bg-white/10 font-medium text-white") : "text-white/70 hover:bg-white/5 hover:text-white",
              )}
            >
              <span className={clsx("w-5 text-center text-xs", active ? (outbound ? "text-brand-900" : "text-mint") : "text-white/50")}>{it.icon}</span>
              {it.label}
              {crmLocked && !outbound && i < items.length ? <span className="ml-auto text-xs text-white/50">🔒</span> : null}
              {it.href === "/inbox" && unread > 0 ? (
                <span className={clsx("ml-auto rounded-full px-1.5 text-xs font-semibold", active ? "bg-brand text-white" : "bg-mint text-brand-900")}>{unread}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {outbound ? (
        <div className="mt-auto rounded-lg border border-white/10 bg-black/15 p-3 text-xs text-white/70">
          <div>Texts today</div>
          <div className="mt-0.5 text-sm font-semibold text-white">
            {textsToday.toLocaleString()} of {dailyCap.toLocaleString()}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-mint" style={{ width: `${Math.min(100, dailyCap ? (textsToday / dailyCap) * 100 : 0)}%` }} />
          </div>
          <Link href="/settings" className="mt-2 inline-block text-white/60 hover:text-white">
            Change daily limit
          </Link>
        </div>
      ) : null}
    </div>
  );
}
