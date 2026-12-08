"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const ITEMS = [
  { href: "/data", label: "Lead Data", icon: "▦" },
  { href: "/contacts", label: "Contacts", icon: "◉" },
  { href: "/inbox", label: "Inbox", icon: "✉" },
  { href: "/campaigns", label: "Campaigns", icon: "➤" },
  { href: "/ai-agent", label: "AI Agent", icon: "✦" },
  { href: "/advances", label: "Funded Advances", icon: "$" },
  { href: "/settings", label: "Settings", icon: "⚙" },
];

export function Nav({ isAdmin, unread }: { isAdmin: boolean; unread: number }) {
  const path = usePathname();
  const items = isAdmin ? [...ITEMS, { href: "/admin", label: "Admin", icon: "★" }] : ITEMS;
  return (
    <nav className="space-y-0.5">
      {items.map((it) => {
        const active = path === it.href || path.startsWith(`${it.href}/`);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={clsx(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition",
              active ? "bg-white/10 font-medium text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
            )}
          >
            <span className={clsx("w-4 text-center", active ? "text-mint" : "text-white/50")}>{it.icon}</span>
            {it.label}
            {it.href === "/inbox" && unread > 0 ? (
              <span className="ml-auto rounded-full bg-mint px-1.5 text-xs font-semibold text-brand-900">{unread}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
